import type {
  ApiResponse,
  InterviewSession,
  InterviewTurn,
  RoleTrack,
  Difficulty,
  AuthUser,
  InviteInfo,
  InviteConfig,
  ChatMessage,
  ChatPollResult,
  ChatStatus,
  ChatThreadView,
  InboxThread,
} from "../types/api";
import type { Language } from "../i18n/translations";
import { getOwnerId } from "./owner";
import { reportRequestFailure } from "./netStatus";

const BASE = "/api/v1";

/** Error de la API con el código estable del backend (se traduce en la UI, no el mensaje). */
export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        // Identifica a este navegador: el servidor solo devuelve SUS entrevistas.
        "X-Owner-Id": getOwnerId(),
        ...(options?.headers ?? {}),
      },
    });
  } catch {
    reportRequestFailure("NETWORK_ERROR");
    throw new ApiError("NETWORK_ERROR", "Network error");
  }

  let json: ApiResponse<T>;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    reportRequestFailure("INTERNAL_ERROR");
    throw new ApiError("INTERNAL_ERROR", `HTTP ${res.status}`);
  }

  if (!json.success) {
    if (json.error?.code === "INTERNAL_ERROR") reportRequestFailure("INTERNAL_ERROR");
    throw new ApiError(
      json.error?.code ?? "INTERNAL_ERROR",
      json.error?.message ?? `HTTP ${res.status}`
    );
  }

  return json.data;
}

export interface CreateSessionPayload {
  candidate_name: string;
  role_track: RoleTrack;
  difficulty: Difficulty;
  total_questions: 3 | 5 | 7;
  time_limit_seconds: 180 | 300 | null;
  /** Idioma en el que la IA debe generar preguntas y feedback. */
  language: Language;
  /** Token del enlace de invitación del entrevistador (opcional). */
  invite_token?: string;
}

export interface CreateSessionResult {
  session: InterviewSession;
  current_turn: InterviewTurn;
}

export interface AnswerPayload {
  candidate_answer: string;
  time_taken_seconds?: number | null;
  /** Idioma en el que la IA debe generar feedback, siguiente pregunta y resumen. */
  language: Language;
}

export interface AnswerResult {
  evaluated_turn: InterviewTurn;
  next_turn: InterviewTurn | null;
  session: InterviewSession;
}

export interface TranslatePayload {
  target: Language;
  texts: string[];
}

export interface TranslateResult {
  /** Mismo orden que `texts`. */
  translations: string[];
}

export interface RegisterPayload {
  account_type: "interviewer" | "practice";
  display_name: string;
  company: string | null;
  username: string;
  password: string;
  password_confirm: string;
}

export interface RecoverPayload {
  username: string;
  recovery_code: string;
  new_password: string;
  new_password_confirm: string;
}

/** El código de recuperación solo viene en registrar, recuperar y regenerar (se muestra una vez). */
export interface AuthWithCode {
  user: AuthUser;
  recovery_code: string;
}

export interface StartTurnResult {
  started_at: string;
  /** Segundos que lleva la pregunta en pantalla, según el reloj del servidor. */
  elapsed_seconds: number;
}

export interface SessionDetail {
  session: InterviewSession;
  turns: InterviewTurn[];
}

export const api = {
  createSession(payload: CreateSessionPayload) {
    return request<CreateSessionResult>("/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  submitAnswer(sessionId: string, turnId: string, payload: AnswerPayload) {
    return request<AnswerResult>(
      `/sessions/${sessionId}/turns/${turnId}/answer`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  /** Avisa que la pregunta ya está en pantalla; devuelve cuánto tiempo lleva (para reanudar). */
  startTurn(sessionId: string, turnId: string) {
    return request<StartTurnResult>(
      `/sessions/${sessionId}/turns/${turnId}/start`,
      { method: "POST" }
    );
  },

  // ─── Cuentas ───
  me() {
    return request<{ user: AuthUser | null }>("/auth/me");
  },

  register(payload: RegisterPayload) {
    return request<AuthWithCode>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  login(username: string, password: string) {
    return request<{ user: AuthUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
  },

  logout() {
    return request<{ logged_out: boolean }>("/auth/logout", { method: "POST", body: "{}" });
  },

  recover(payload: RecoverPayload) {
    return request<AuthWithCode>("/auth/recover", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  changePassword(payload: {
    current_password: string;
    new_password: string;
    new_password_confirm: string;
  }) {
    return request<{ changed: boolean }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  regenerateRecoveryCode(password: string) {
    return request<{ recovery_code: string }>("/auth/recovery-code", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
  },

  listSessions() {
    return request<InterviewSession[]>("/sessions");
  },

  /** Sesiones de candidatos que usaron el enlace del entrevistador. */
  listParticipants() {
    return request<InterviewSession[]>("/sessions/participants");
  },

  getSession(sessionId: string) {
    return request<SessionDetail>(`/sessions/${sessionId}`);
  },

  translate(payload: TranslatePayload) {
    return request<TranslateResult>("/translate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteSession(sessionId: string) {
    return request<{ deleted: boolean }>(`/sessions/${sessionId}`, {
      method: "DELETE",
    });
  },

  // ─── Invites ───
  getInvite() {
    return request<InviteInfo>("/invites");
  },

  regenerateInvite() {
    return request<InviteInfo>("/invites/regenerate", {
      method: "POST",
      body: "{}",
    });
  },

  saveInviteConfig(config: InviteConfig) {
    return request<InviteInfo>("/invites/config", {
      method: "PUT",
      body: JSON.stringify(config),
    });
  },

  resolveInvite(token: string) {
    return request<{
      valid: boolean;
      interviewer_id: string;
      config: InviteConfig | null;
    }>(`/invites/resolve/${encodeURIComponent(token)}`);
  },

  // ─── TECHI: agente IA y chat con el entrevistador ───
  techiAsk(payload: {
    token: string;
    message: string;
    lang: Language;
    history: Array<{ role: "user" | "assistant"; content: string }>;
  }) {
    return request<{ reply: string }>("/chat/ask", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  chatRequest(payload: { token: string; name: string }) {
    return request<{ available: boolean; thread: ChatThreadView | null }>("/chat/threads", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  chatPoll(threadId: string, after: number) {
    return request<ChatPollResult>(`/chat/threads/${threadId}/poll?after=${after}`);
  },

  chatSend(threadId: string, body: string) {
    return request<ChatMessage>(`/chat/threads/${threadId}/messages`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
  },

  chatClose(threadId: string) {
    return request<{ status: ChatStatus }>(`/chat/threads/${threadId}/close`, {
      method: "POST",
      body: "{}",
    });
  },

  /** Borra la conversación del servidor. `keepalive` permite enviarla aunque se esté cerrando la pestaña. */
  chatDelete(threadId: string, keepalive = false) {
    return request<{ deleted: boolean }>(`/chat/threads/${threadId}/delete`, {
      method: "POST",
      body: "{}",
      keepalive,
    });
  },

  chatInbox() {
    return request<{ threads: InboxThread[] }>("/chat/interviewer/inbox");
  },

  chatAccept(threadId: string) {
    return request<{ status: ChatStatus }>(`/chat/interviewer/threads/${threadId}/accept`, {
      method: "POST",
      body: "{}",
    });
  },

  chatDecline(threadId: string) {
    return request<{ status: ChatStatus }>(`/chat/interviewer/threads/${threadId}/decline`, {
      method: "POST",
      body: "{}",
    });
  },

  chatInterviewerMessages(threadId: string, after: number) {
    return request<{ status: ChatStatus; messages: ChatMessage[] }>(
      `/chat/interviewer/threads/${threadId}/messages?after=${after}`
    );
  },

  chatInterviewerSend(threadId: string, body: string) {
    return request<ChatMessage>(`/chat/interviewer/threads/${threadId}/messages`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
  },

  chatInterviewerClose(threadId: string) {
    return request<{ status: ChatStatus }>(`/chat/interviewer/threads/${threadId}/close`, {
      method: "POST",
      body: "{}",
    });
  },

  /** Reporta infracción de anti-cheat (cambio de pestaña / pérdida de foco). */
  reportCheat(sessionId: string) {
    return request<{
      warnings: number;
      blocked: boolean;
      session: InterviewSession;
    }>(`/sessions/${sessionId}/cheat`, {
      method: "POST",
      body: "{}",
    });
  },

  /** Candidato sale sin terminar la prueba → estado Descartado. */
  abandonSession(sessionId: string) {
    return request<{ session: InterviewSession }>(`/sessions/${sessionId}/abandon`, {
      method: "POST",
      body: "{}",
    });
  },
};
