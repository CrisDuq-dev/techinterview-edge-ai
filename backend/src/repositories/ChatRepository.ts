/**
 * Acceso a datos del chat TECHI (hilos, mensajes y presencia del entrevistador).
 */
export type ChatStatus = "requested" | "active" | "declined" | "expired" | "closed";
export type ChatSender = "participant" | "interviewer";

export interface ChatThreadRow {
  id: string;
  interviewer_id: string;
  participant_owner_id: string;
  participant_name: string;
  status: ChatStatus;
  interviewer_read_id: number;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageRow {
  id: number;
  thread_id: string;
  sender: ChatSender;
  body: string;
  created_at: string;
}

export interface InboxRow extends ChatThreadRow {
  unread: number;
  last_message_id: number | null;
}

/** Segundos que una solicitud espera respuesta antes de darse por no atendida. */
export const REQUEST_TTL_SECONDS = 90;
/** Segundos sin "latido" tras los cuales el entrevistador se considera no disponible. */
export const PRESENCE_TTL_SECONDS = 75;

export class ChatRepository {
  constructor(private readonly db: D1Database) {}

  // ── Presencia ─────────────────────────────────────────

  async touchPresence(userId: string): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO chat_presence (user_id, last_seen) VALUES (?, datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET last_seen = datetime('now')`
      )
      .bind(userId)
      .run();
  }

  async isOnline(userId: string): Promise<boolean> {
    const row = await this.db
      .prepare(`SELECT 1 AS ok FROM chat_presence WHERE user_id = ? AND last_seen >= datetime('now', ?)`)
      .bind(userId, `-${PRESENCE_TTL_SECONDS} seconds`)
      .first<{ ok: number }>();
    return !!row;
  }

  async interviewerName(userId: string): Promise<string> {
    const row = await this.db
      .prepare(`SELECT display_name FROM users WHERE id = ?`)
      .bind(userId)
      .first<{ display_name: string }>();
    return row?.display_name ?? "";
  }

  /**
   * Entrevistador dueño de un enlace, aunque el enlace haya vencido, se haya desactivado o
   * regenerado. Solo sirve para el chat/TECHI: empezar una prueba sigue exigiendo un enlace vigente.
   */
  async findInterviewerByToken(token: string): Promise<string | null> {
    const row = await this.db
      .prepare(
        `SELECT user_id FROM invites WHERE token = ?
         UNION
         SELECT user_id FROM invite_token_history WHERE token = ?
         LIMIT 1`
      )
      .bind(token, token)
      .first<{ user_id: string }>();
    return row?.user_id ?? null;
  }

  // ── Hilos ─────────────────────────────────────────────

  async findById(id: string): Promise<ChatThreadRow | null> {
    return this.db.prepare(`SELECT * FROM chat_threads WHERE id = ?`).bind(id).first<ChatThreadRow>();
  }

  async findOpenForParticipant(interviewerId: string, ownerId: string): Promise<ChatThreadRow | null> {
    return this.db
      .prepare(
        `SELECT * FROM chat_threads
          WHERE interviewer_id = ? AND participant_owner_id = ?
            AND status IN ('requested', 'active')
          ORDER BY created_at DESC LIMIT 1`
      )
      .bind(interviewerId, ownerId)
      .first<ChatThreadRow>();
  }

  async create(
    id: string,
    interviewerId: string,
    ownerId: string,
    name: string
  ): Promise<ChatThreadRow> {
    const row = await this.db
      .prepare(
        `INSERT INTO chat_threads (id, interviewer_id, participant_owner_id, participant_name)
         VALUES (?, ?, ?, ?)
         RETURNING *`
      )
      .bind(id, interviewerId, ownerId, name)
      .first<ChatThreadRow>();
    if (!row) throw new Error("Failed to create chat thread");
    return row;
  }

  async setStatus(id: string, status: ChatStatus): Promise<ChatThreadRow> {
    const row = await this.db
      .prepare(
        `UPDATE chat_threads SET status = ?, updated_at = datetime('now') WHERE id = ? RETURNING *`
      )
      .bind(status, id)
      .first<ChatThreadRow>();
    if (!row) throw new Error("Failed to update chat thread");
    return row;
  }

  /** Hilos pendientes (no vencidos) y activos del entrevistador, con no leídos. */
  async listForInterviewer(userId: string): Promise<InboxRow[]> {
    const { results } = await this.db
      .prepare(
        `SELECT t.*,
                (SELECT COUNT(*) FROM chat_messages m
                  WHERE m.thread_id = t.id AND m.sender = 'participant'
                    AND m.id > t.interviewer_read_id) AS unread,
                (SELECT MAX(m.id) FROM chat_messages m WHERE m.thread_id = t.id) AS last_message_id
           FROM chat_threads t
          WHERE t.interviewer_id = ?
            AND ( (t.status = 'requested' AND t.created_at >= datetime('now', ?))
               OR (t.status = 'active' AND t.updated_at >= datetime('now', '-6 hours')) )
          ORDER BY t.created_at ASC`
      )
      .bind(userId, `-${REQUEST_TTL_SECONDS} seconds`)
      .all<InboxRow>();
    return results ?? [];
  }

  /** Borra un hilo y sus mensajes (cascada). */
  async deleteThread(id: string): Promise<void> {
    await this.db.prepare(`DELETE FROM chat_threads WHERE id = ?`).bind(id).run();
  }

  /**
   * Borra las conversaciones que ya no deben existir (los mensajes se borran en cascada):
   *  - toda conversación a los 30 minutos de abrirse (la misma ventana que dura un enlace),
   *  - las ya terminadas / rechazadas / vencidas hace más de 10 minutos,
   * y los enlaces retirados con más de 7 días.
   */
  async purgeExpired(): Promise<void> {
    await this.db.batch([
      this.db.prepare(`DELETE FROM chat_threads WHERE created_at < datetime('now', '-30 minutes')`),
      this.db.prepare(
        `DELETE FROM chat_threads
          WHERE status IN ('declined', 'expired', 'closed')
            AND updated_at < datetime('now', '-10 minutes')`
      ),
      this.db.prepare(`DELETE FROM invite_token_history WHERE retired_at < datetime('now', '-7 days')`),
    ]);
  }

  // ── Mensajes ──────────────────────────────────────────

  async addMessage(threadId: string, sender: ChatSender, body: string): Promise<ChatMessageRow> {
    const row = await this.db
      .prepare(
        `INSERT INTO chat_messages (thread_id, sender, body) VALUES (?, ?, ?) RETURNING *`
      )
      .bind(threadId, sender, body)
      .first<ChatMessageRow>();
    if (!row) throw new Error("Failed to add chat message");
    await this.db
      .prepare(`UPDATE chat_threads SET updated_at = datetime('now') WHERE id = ?`)
      .bind(threadId)
      .run();
    return row;
  }

  async messagesAfter(threadId: string, afterId: number): Promise<ChatMessageRow[]> {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM chat_messages WHERE thread_id = ? AND id > ? ORDER BY id ASC LIMIT 100`
      )
      .bind(threadId, afterId)
      .all<ChatMessageRow>();
    return results ?? [];
  }

  async markRead(threadId: string, readId: number): Promise<void> {
    await this.db
      .prepare(
        `UPDATE chat_threads
            SET interviewer_read_id = MAX(interviewer_read_id, ?)
          WHERE id = ?`
      )
      .bind(readId, threadId)
      .run();
  }
}
