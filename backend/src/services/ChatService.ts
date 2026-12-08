import {
  ChatRepository,
  REQUEST_TTL_SECONDS,
  type ChatMessageRow,
  type ChatStatus,
  type ChatThreadRow,
} from "../repositories/ChatRepository";
import { generateUuid } from "../utils/uuid";
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from "../utils/errors";
import type { UserRow } from "../types/domain";

export interface ChatMessageView {
  id: number;
  sender: "participant" | "interviewer";
  body: string;
  created_at: string;
}

export interface ParticipantThreadView {
  id: string;
  status: ChatStatus;
  interviewer_name: string;
}

export interface ParticipantPoll {
  status: ChatStatus;
  interviewer_name: string;
  messages: ChatMessageView[];
}

export interface InboxThreadView {
  id: string;
  participant_name: string;
  status: "requested" | "active";
  created_at: string;
  unread: number;
  last_message_id: number | null;
}

const toMessage = (m: ChatMessageRow): ChatMessageView => ({
  id: m.id,
  sender: m.sender,
  body: m.body,
  created_at: m.created_at,
});

/** SQLite datetime (UTC, "YYYY-MM-DD HH:MM:SS") → milisegundos. */
function sqliteMs(value: string): number {
  return Date.parse(value.replace(" ", "T") + "Z");
}

function cleanBody(body: string): string {
  const text = body.trim();
  if (text.length === 0 || text.length > 500) {
    throw new ValidationError("Message must be between 1 and 500 characters");
  }
  return text;
}

/**
 * Chat TECHI: el participante pide hablar con el entrevistador, este acepta o rechaza,
 * y mientras el hilo esté activo se intercambian mensajes (el cliente consulta cada pocos segundos).
 */
export class ChatService {
  private readonly repo: ChatRepository;

  constructor(db: D1Database) {
    this.repo = new ChatRepository(db);
  }

  // ── Lado participante (se identifica con el token del enlace + su X-Owner-Id) ──

  /**
   * Pide hablar con el entrevistador dueño del enlace.
   * Si el entrevistador no tiene la app abierta, responde available=false sin crear nada.
   */
  async request(
    token: string,
    ownerId: string,
    name: string
  ): Promise<{ available: boolean; thread: ParticipantThreadView | null }> {
    // Funciona también con un enlace vencido o retirado: así el participante puede pedir uno nuevo
    const interviewerId = await this.repo.findInterviewerByToken(token.trim().toLowerCase());
    if (!interviewerId) throw new NotFoundError("Invite");
    await this.repo.purgeExpired();

    const interviewerName = await this.repo.interviewerName(interviewerId);

    // ¿Ya hay una conversación abierta de este navegador con este entrevistador?
    const open = await this.repo.findOpenForParticipant(interviewerId, ownerId);
    if (open) {
      const fresh = await this.expireIfStale(open);
      if (fresh.status === "requested" || fresh.status === "active") {
        return {
          available: true,
          thread: { id: fresh.id, status: fresh.status, interviewer_name: interviewerName },
        };
      }
    }

    if (!(await this.repo.isOnline(interviewerId))) {
      return { available: false, thread: null };
    }

    const thread = await this.repo.create(generateUuid(), interviewerId, ownerId, name);
    return {
      available: true,
      thread: { id: thread.id, status: thread.status, interviewer_name: interviewerName },
    };
  }

  async participantPoll(threadId: string, ownerId: string, afterId: number): Promise<ParticipantPoll> {
    let thread = await this.mustBeParticipant(threadId, ownerId);
    thread = await this.expireIfStale(thread);

    const showMessages = thread.status === "active" || thread.status === "closed";
    const messages = showMessages ? await this.repo.messagesAfter(thread.id, afterId) : [];

    return {
      status: thread.status,
      interviewer_name: await this.repo.interviewerName(thread.interviewer_id),
      messages: messages.map(toMessage),
    };
  }

  async participantSend(threadId: string, ownerId: string, body: string): Promise<ChatMessageView> {
    const thread = await this.mustBeParticipant(threadId, ownerId);
    if (thread.status !== "active") throw new ConflictError("Chat is not active");
    const message = await this.repo.addMessage(thread.id, "participant", cleanBody(body));
    return toMessage(message);
  }

  /** Borra la conversación (termina la prueba, sale del sistema…). Es idempotente. */
  async participantDelete(threadId: string, ownerId: string): Promise<{ deleted: boolean }> {
    const thread = await this.repo.findById(threadId);
    if (!thread || thread.participant_owner_id !== ownerId) return { deleted: false };
    await this.repo.deleteThread(thread.id);
    return { deleted: true };
  }

  /** El participante cancela la solicitud o termina la conversación y vuelve con TECHI. */
  async participantClose(threadId: string, ownerId: string): Promise<{ status: ChatStatus }> {
    const thread = await this.mustBeParticipant(threadId, ownerId);
    if (thread.status === "requested" || thread.status === "active") {
      const updated = await this.repo.setStatus(thread.id, "closed");
      return { status: updated.status };
    }
    return { status: thread.status };
  }

  // ── Lado entrevistador (sesión iniciada) ──

  async inbox(user: UserRow): Promise<InboxThreadView[]> {
    this.mustBeInterviewer(user);
    await this.repo.touchPresence(user.id);
    await this.repo.purgeExpired();

    const rows = await this.repo.listForInterviewer(user.id);
    return rows.map((r) => ({
      id: r.id,
      participant_name: r.participant_name,
      status: r.status === "requested" ? "requested" : "active",
      created_at: r.created_at,
      unread: r.unread ?? 0,
      last_message_id: r.last_message_id ?? null,
    }));
  }

  async accept(user: UserRow, threadId: string): Promise<{ status: ChatStatus }> {
    const thread = await this.mustBeInterviewerOf(user, threadId);
    if (thread.status === "active") return { status: "active" };
    const fresh = await this.expireIfStale(thread);
    if (fresh.status !== "requested") throw new ConflictError("Request is no longer available");
    const updated = await this.repo.setStatus(fresh.id, "active");
    return { status: updated.status };
  }

  async decline(user: UserRow, threadId: string): Promise<{ status: ChatStatus }> {
    const thread = await this.mustBeInterviewerOf(user, threadId);
    if (thread.status !== "requested") return { status: thread.status };
    const updated = await this.repo.setStatus(thread.id, "declined");
    return { status: updated.status };
  }

  async interviewerMessages(
    user: UserRow,
    threadId: string,
    afterId: number
  ): Promise<{ status: ChatStatus; messages: ChatMessageView[] }> {
    const thread = await this.mustBeInterviewerOf(user, threadId);
    const messages = await this.repo.messagesAfter(thread.id, afterId);
    const lastParticipant = messages.filter((m) => m.sender === "participant").pop();
    if (lastParticipant) await this.repo.markRead(thread.id, lastParticipant.id);
    return { status: thread.status, messages: messages.map(toMessage) };
  }

  async interviewerSend(user: UserRow, threadId: string, body: string): Promise<ChatMessageView> {
    const thread = await this.mustBeInterviewerOf(user, threadId);
    if (thread.status !== "active") throw new ConflictError("Chat is not active");
    const message = await this.repo.addMessage(thread.id, "interviewer", cleanBody(body));
    return toMessage(message);
  }

  async interviewerClose(user: UserRow, threadId: string): Promise<{ status: ChatStatus }> {
    const thread = await this.mustBeInterviewerOf(user, threadId);
    if (thread.status === "requested" || thread.status === "active") {
      const updated = await this.repo.setStatus(thread.id, "closed");
      return { status: updated.status };
    }
    return { status: thread.status };
  }

  // ── Utilidades ──

  private mustBeInterviewer(user: UserRow): void {
    if (user.role !== "interviewer") {
      throw new UnauthorizedError("Only interviewers can use this chat");
    }
  }

  private async mustBeInterviewerOf(user: UserRow, threadId: string): Promise<ChatThreadRow> {
    this.mustBeInterviewer(user);
    const thread = await this.repo.findById(threadId);
    if (!thread || thread.interviewer_id !== user.id) throw new NotFoundError("Chat", threadId);
    return thread;
  }

  private async mustBeParticipant(threadId: string, ownerId: string): Promise<ChatThreadRow> {
    const thread = await this.repo.findById(threadId);
    if (!thread || thread.participant_owner_id !== ownerId) throw new NotFoundError("Chat", threadId);
    return thread;
  }

  /** Una solicitud sin respuesta tras REQUEST_TTL_SECONDS pasa a "expired". */
  private async expireIfStale(thread: ChatThreadRow): Promise<ChatThreadRow> {
    if (thread.status !== "requested") return thread;
    const ageMs = Date.now() - sqliteMs(thread.created_at);
    if (Number.isNaN(ageMs) || ageMs <= REQUEST_TTL_SECONDS * 1000) return thread;
    return this.repo.setStatus(thread.id, "expired");
  }
}
