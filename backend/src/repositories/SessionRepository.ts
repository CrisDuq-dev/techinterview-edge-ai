import type { Env } from "../types/env";
import type {
  InterviewSession,
  InterviewTurn,
  Difficulty,
  RoleTrack,
  SessionStatus,
  Language,
  Principal,
} from "../types/domain";
import { ConflictError, NotFoundError } from "../utils/errors";

/**
 * Data-access layer for interview_sessions and interview_turns.
 * All SQL is parameterized; foreign-key cascades are enforced by D1 schema.
 */
export class SessionRepository {
  constructor(private readonly db: D1Database) {}

  async createSession(params: {
    id: string;
    candidate_name: string;
    role_track: RoleTrack;
    difficulty: Difficulty;
    time_limit_seconds: number | null;
    total_questions: number;
    owner_id: string;
    user_id: string | null;
    via_invite?: number;
  }): Promise<InterviewSession> {
    const result = await this.db
      .prepare(
        `INSERT INTO interview_sessions
          (id, candidate_name, role_track, difficulty, time_limit_seconds, total_questions, owner_id, user_id, via_invite)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING *`
      )
      .bind(
        params.id,
        params.candidate_name,
        params.role_track,
        params.difficulty,
        params.time_limit_seconds,
        params.total_questions,
        params.owner_id,
        params.user_id,
        params.via_invite ?? 0
      )
      .first<InterviewSession>();

    if (!result) {
      throw new Error("Failed to create session");
    }
    return result;
  }

  async findSessionById(id: string): Promise<InterviewSession | null> {
    return this.db
      .prepare(`SELECT * FROM interview_sessions WHERE id = ?`)
      .bind(id)
      .first<InterviewSession>();
  }

  async requireSession(id: string): Promise<InterviewSession> {
    const session = await this.findSessionById(id);
    if (!session) {
      throw new NotFoundError("Session", id);
    }
    return session;
  }

  /**
   * Entrevista del navegador o de la cuenta indicada. Si es de otra persona responde como si
   * no existiera (404). `user_id = NULL` nunca coincide, así que sin cuenta solo cuenta el navegador.
   */
  async requireOwnedSession(id: string, who: Principal): Promise<InterviewSession> {
    const session = await this.db
      .prepare(
        `SELECT * FROM interview_sessions WHERE id = ? AND (owner_id = ? OR user_id = ?)`
      )
      .bind(id, who.ownerId, who.userId)
      .first<InterviewSession>();
    if (!session) {
      throw new NotFoundError("Session", id);
    }
    return session;
  }

  /**
   * Historial personal (práctica). Las pruebas hechas por enlace de invitación (via_invite = 1)
   * NUNCA se listan aquí: pertenecen al entrevistador y solo él las ve en su centro de control.
   */
  async listSessions(who: Principal): Promise<InterviewSession[]> {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM interview_sessions
         WHERE (owner_id = ? OR user_id = ?)
           AND via_invite = 0
         ORDER BY created_at DESC LIMIT 100`
      )
      .bind(who.ownerId, who.userId)
      .all<InterviewSession>();
    return results ?? [];
  }

  /**
   * Sesiones de candidatos que usaron el enlace del entrevistador.
   * Filtra por user_id = entrevistador y via_invite = 1.
   */
  async listParticipants(interviewerId: string): Promise<InterviewSession[]> {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM interview_sessions
         WHERE user_id = ? AND via_invite = 1
         ORDER BY created_at DESC LIMIT 200`
      )
      .bind(interviewerId)
      .all<InterviewSession>();
    return results ?? [];
  }

  async updateSession(
    id: string,
    updates: Partial<{
      current_question_index: number;
      status: SessionStatus;
      overall_score: number;
      executive_summary: string;
      summary_lang: Language;
      cheat_warnings: number;
    }>
  ): Promise<InterviewSession> {
    const sets: string[] = [];
    const values: unknown[] = [];

    if (updates.current_question_index !== undefined) {
      sets.push("current_question_index = ?");
      values.push(updates.current_question_index);
    }
    if (updates.status !== undefined) {
      sets.push("status = ?");
      values.push(updates.status);
    }
    if (updates.overall_score !== undefined) {
      sets.push("overall_score = ?");
      values.push(updates.overall_score);
    }
    if (updates.executive_summary !== undefined) {
      sets.push("executive_summary = ?");
      values.push(updates.executive_summary);
    }
    if (updates.summary_lang !== undefined) {
      sets.push("summary_lang = ?");
      values.push(updates.summary_lang);
    }
    if (updates.cheat_warnings !== undefined) {
      sets.push("cheat_warnings = ?");
      values.push(updates.cheat_warnings);
    }

    if (sets.length === 0) {
      return this.requireSession(id);
    }

    values.push(id);
    const result = await this.db
      .prepare(
        `UPDATE interview_sessions SET ${sets.join(", ")} WHERE id = ? RETURNING *`
      )
      .bind(...values)
      .first<InterviewSession>();

    if (!result) {
      throw new NotFoundError("Session", id);
    }
    return result;
  }

  async deleteSession(id: string, who: Principal): Promise<void> {
    const result = await this.db
      .prepare(
        `DELETE FROM interview_sessions
          WHERE id = ?
            AND (user_id = ? OR (owner_id = ? AND via_invite = 0))`
      )
      .bind(id, who.userId, who.ownerId)
      .run();
    if (result.meta.changes === 0) {
      throw new NotFoundError("Session", id);
    }
  }

  // ── Turns ──────────────────────────────────────────────

  async createTurn(params: {
    id: string;
    session_id: string;
    turn_number: number;
    question_text: string;
    question_topic: string;
    question_lang: Language;
    expected_concepts_json: string;
  }): Promise<InterviewTurn> {
    const result = await this.db
      .prepare(
        `INSERT INTO interview_turns
          (id, session_id, turn_number, question_text, question_topic, question_lang, expected_concepts_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         RETURNING *`
      )
      .bind(
        params.id,
        params.session_id,
        params.turn_number,
        params.question_text,
        params.question_topic,
        params.question_lang,
        params.expected_concepts_json
      )
      .first<InterviewTurn>();

    if (!result) {
      throw new Error("Failed to create turn");
    }
    return result;
  }

  async findTurnById(id: string): Promise<InterviewTurn | null> {
    return this.db
      .prepare(`SELECT * FROM interview_turns WHERE id = ?`)
      .bind(id)
      .first<InterviewTurn>();
  }

  async requireTurn(id: string): Promise<InterviewTurn> {
    const turn = await this.findTurnById(id);
    if (!turn) {
      throw new NotFoundError("Turn", id);
    }
    return turn;
  }

  /**
   * Marca la pregunta como "mostrada" la primera vez (las siguientes llamadas no cambian la hora)
   * y devuelve cuántos segundos han pasado desde entonces, según el reloj del servidor.
   * Devuelve null si el turno no existe o ya fue respondido.
   */
  async startTurn(
    id: string
  ): Promise<{ started_at: string; elapsed_seconds: number } | null> {
    return this.db
      .prepare(
        `UPDATE interview_turns
            SET started_at = COALESCE(started_at, datetime('now'))
          WHERE id = ? AND answered_at IS NULL
          RETURNING started_at,
            CAST(strftime('%s', 'now') AS INTEGER)
              - CAST(strftime('%s', started_at) AS INTEGER) AS elapsed_seconds`
      )
      .bind(id)
      .first<{ started_at: string; elapsed_seconds: number }>();
  }

  async listTurnsBySession(sessionId: string): Promise<InterviewTurn[]> {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM interview_turns WHERE session_id = ? ORDER BY turn_number ASC`
      )
      .bind(sessionId)
      .all<InterviewTurn>();
    return results ?? [];
  }

  async updateTurn(
    id: string,
    updates: {
      candidate_answer: string;
      time_taken_seconds: number | null;
      score_technical_accuracy: number;
      score_depth_clarity: number;
      score_edge_cases: number;
      turn_average_score: number;
      feedback_strengths: string;
      feedback_gaps: string;
      ideal_reference_answer: string;
      feedback_lang: Language;
    }
  ): Promise<InterviewTurn> {
    const result = await this.db
      .prepare(
        `UPDATE interview_turns SET
          candidate_answer = ?,
          time_taken_seconds = ?,
          score_technical_accuracy = ?,
          score_depth_clarity = ?,
          score_edge_cases = ?,
          turn_average_score = ?,
          feedback_strengths = ?,
          feedback_gaps = ?,
          ideal_reference_answer = ?,
          feedback_lang = ?,
          answered_at = datetime('now')
         WHERE id = ? AND answered_at IS NULL
         RETURNING *`
      )
      .bind(
        updates.candidate_answer,
        updates.time_taken_seconds,
        updates.score_technical_accuracy,
        updates.score_depth_clarity,
        updates.score_edge_cases,
        updates.turn_average_score,
        updates.feedback_strengths,
        updates.feedback_gaps,
        updates.ideal_reference_answer,
        updates.feedback_lang,
        id
      )
      .first<InterviewTurn>();

    if (!result) {
      throw new ConflictError("This turn has already been answered");
    }
    return result;
  }
  /**
   * Temas y textos de preguntas recientes del mismo track+dificultad.
   * Evita repetición entre candidatos (aprox. 3 sesiones × hasta 7 preguntas = 21).
   */
  async listRecentQuestionFingerprints(params: {
    role_track: string;
    difficulty: string;
    exclude_session_id?: string;
    limit?: number;
  }): Promise<Array<{ question_topic: string; question_text: string }>> {
    const limit = params.limit ?? 21;
    const exclude = params.exclude_session_id ?? "";
    const rows = await this.db
      .prepare(
        `SELECT t.question_topic AS question_topic, t.question_text AS question_text
           FROM interview_turns t
           INNER JOIN interview_sessions s ON s.id = t.session_id
          WHERE s.role_track = ?
            AND s.difficulty = ?
            AND (? = '' OR s.id != ?)
          ORDER BY s.created_at DESC, t.turn_number DESC
          LIMIT ?`
      )
      .bind(params.role_track, params.difficulty, exclude, exclude, limit)
      .all<{ question_topic: string; question_text: string }>();

    return rows.results ?? [];
  }

}
