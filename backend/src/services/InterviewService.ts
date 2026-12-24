import type { Env } from "../types/env";
import type {
  Principal,
  InterviewSession,
  InterviewTurn,
  RoleTrack,
  Difficulty,
  Language,
  SessionWithTurns,
} from "../types/domain";
import { SessionRepository } from "../repositories/SessionRepository";
import { AIService } from "../ai/AIService";
import { InviteService } from "./InviteService";
import { generateUuid } from "../utils/uuid";
import { ConflictError, NotFoundError, ValidationError } from "../utils/errors";

/**
 * Application service orchestrating session lifecycle, AI generation/evaluation,
 * and persistence. Controllers call only this layer.
 */
export class InterviewService {
  private readonly repo: SessionRepository;
  private readonly ai: AIService;
  private readonly invites: InviteService;

  constructor(env: Env) {
    this.repo = new SessionRepository(env.DB);
    this.ai = new AIService(env.AI);
    this.invites = new InviteService(env.DB);
  }

  private async buildAvoidList(
    role_track: string,
    difficulty: string,
    exclude_session_id?: string
  ): Promise<{ avoid_topics: string[]; avoid_question_snippets: string[] }> {
    const rows = await this.repo.listRecentQuestionFingerprints({
      role_track,
      difficulty,
      exclude_session_id,
      limit: 21,
    });
    const topics: string[] = [];
    const snippets: string[] = [];
    const seenT = new Set<string>();
    for (const r of rows) {
      const topic = (r.question_topic || "").trim();
      if (topic && !seenT.has(topic.toLowerCase())) {
        seenT.add(topic.toLowerCase());
        topics.push(topic);
      }
      const text = (r.question_text || "").trim();
      if (text) snippets.push(text.slice(0, 160));
    }
    return { avoid_topics: topics, avoid_question_snippets: snippets };
  }



  async createSession(input: {
    principal: Principal;
    candidate_name: string;
    role_track: RoleTrack;
    difficulty: Difficulty;
    total_questions: number;
    time_limit_seconds: number | null;
    language: Language;
    /** Token del enlace de invitación (si viene de un entrevistador). */
    invite_token?: string;
  }): Promise<{ session: InterviewSession; current_turn: InterviewTurn }> {
    const sessionId = generateUuid();

    // Resolver el invite si viene token → la sesión quedará asociada al entrevistador.
    // Si el invite tiene configuración, se usa esa (el candidato no puede cambiarla).
    let interviewerId: string | null = input.principal.userId;
    let viaInvite = 0;
    let roleTrack = input.role_track;
    let difficulty = input.difficulty;
    let totalQuestions = input.total_questions;
    let timeLimit = input.time_limit_seconds;

    if (input.invite_token) {
      const resolved = await this.invites.resolveToken(input.invite_token);
      interviewerId = resolved.interviewerId;
      viaInvite = 1;
      if (resolved.config) {
        roleTrack = resolved.config.role_track;
        difficulty = resolved.config.difficulty;
        totalQuestions = resolved.config.total_questions;
        timeLimit = resolved.config.time_limit_seconds;
      }
    }

    // Primero la IA y después la base de datos: si la IA falla no queda en el historial
    // una entrevista "En progreso" vacía. Guardar en D1 toma milisegundos, así que no
    // se pierde tiempo por hacerlo en este orden.
    const avoid = await this.buildAvoidList(roleTrack, difficulty);
    const generated = await this.ai.generateNextQuestion({
      role_track: roleTrack,
      difficulty: difficulty,
      turn_number: 1,
      total_questions: totalQuestions,
      previous_turns: [],
      language: input.language,
      avoid_topics: avoid.avoid_topics,
      avoid_question_snippets: avoid.avoid_question_snippets,
    });

    const session = await this.repo.createSession({
      id: sessionId,
      candidate_name: input.candidate_name.trim(),
      role_track: roleTrack,
      difficulty: difficulty,
      time_limit_seconds: timeLimit,
      total_questions: totalQuestions,
      owner_id: input.principal.ownerId,
      user_id: interviewerId,
      via_invite: viaInvite,
    });

    const turn = await this.repo.createTurn({
      id: generateUuid(),
      session_id: sessionId,
      turn_number: 1,
      question_text: generated.question_text,
      question_topic: generated.question_topic,
      question_lang: input.language,
      expected_concepts_json: JSON.stringify(generated.expected_concepts),
    });

    return { session, current_turn: turn };
  }

  async submitAnswer(input: {
    principal: Principal;
    sessionId: string;
    turnId: string;
    candidate_answer: string;
    time_taken_seconds?: number | null;
    language: Language;
  }): Promise<{
    evaluated_turn: InterviewTurn;
    next_turn: InterviewTurn | null;
    session: InterviewSession;
  }> {
    const session = await this.repo.requireOwnedSession(input.sessionId, input.principal);

    if (session.status === "completed") {
      throw new ConflictError("Session is already completed");
    }
    if (session.status === "blocked") {
      throw new ConflictError("Session has been blocked due to suspicious activity");
    }
    if (session.status === "abandoned") {
      throw new ConflictError("Session was discarded and can no longer be taken");
    }

    const turn = await this.repo.requireTurn(input.turnId);

    if (turn.session_id !== session.id) {
      throw new ValidationError("Turn does not belong to this session");
    }

    if (turn.answered_at) {
      throw new ConflictError("This turn has already been answered");
    }

    let expectedConcepts: string[] = [];
    try {
      expectedConcepts = JSON.parse(turn.expected_concepts_json) as string[];
    } catch {
      expectedConcepts = [];
    }

    // El tiempo lo manda el reloj del servidor, no el navegador.
    let timeTaken = input.time_taken_seconds ?? null;
    let late = false;
    if (turn.started_at) {
      const started = Date.parse(turn.started_at.replace(" ", "T") + "Z");
      const elapsed = Math.floor((Date.now() - started) / 1000);
      timeTaken = Math.min(3600, Math.max(timeTaken ?? 0, elapsed));
      // Margen de 60 s para el envío automático y conexiones lentas.
      late =
        session.via_invite === 1 &&
        session.time_limit_seconds !== null &&
        elapsed > session.time_limit_seconds + 60;
    }

    const evaluation = await this.ai.evaluateCandidateAnswer({
      role_track: session.role_track,
      difficulty: session.difficulty,
      question_text: turn.question_text,
      question_topic: turn.question_topic,
      expected_concepts: expectedConcepts,
      candidate_answer: late ? "" : input.candidate_answer,
      time_taken_seconds: timeTaken,
      time_limit_seconds: session.time_limit_seconds,
      language: input.language,
    });

    const avg =
      (evaluation.score_technical_accuracy +
        evaluation.score_depth_clarity +
        evaluation.score_edge_cases) /
      3;

    const changes = {
      candidate_answer: input.candidate_answer,
      time_taken_seconds: timeTaken,
      score_technical_accuracy: evaluation.score_technical_accuracy,
      score_depth_clarity: evaluation.score_depth_clarity,
      score_edge_cases: evaluation.score_edge_cases,
      turn_average_score: Math.round(avg * 100) / 100,
      feedback_strengths: evaluation.feedback_strengths,
      feedback_gaps: evaluation.feedback_gaps,
      ideal_reference_answer: evaluation.ideal_reference_answer,
      feedback_lang: input.language,
    };

    // Primero todo lo que depende de la IA y después se guarda: si la IA falla,
    // la pregunta sigue sin responder y se puede reintentar.
    const turns = (await this.repo.listTurnsBySession(session.id)).map((t) =>
      t.id === turn.id ? { ...t, ...changes, answered_at: new Date().toISOString() } : t
    );

    if (session.current_question_index >= session.total_questions) {
      const scored = turns.filter((t) => t.turn_average_score !== null);
      const overall = scored.length
        ? scored.reduce((s, t) => s + (t.turn_average_score ?? 0), 0) / scored.length
        : 0;
      const overallRounded = Math.round(overall * 100) / 100;
      const summary = await this.ai.generateSessionSummary({
        role_track: session.role_track,
        difficulty: session.difficulty,
        candidate_name: session.candidate_name,
        turns,
        overall_score: overallRounded,
        language: input.language,
      });
      const evaluatedTurn = await this.repo.updateTurn(turn.id, changes);
      const updated = await this.repo.updateSession(session.id, {
        status: "completed",
        overall_score: overallRounded,
        executive_summary: summary,
        summary_lang: input.language,
      });
      return { evaluated_turn: evaluatedTurn, next_turn: null, session: updated };
    }

    const nextNumber = session.current_question_index + 1;
    const avoid = await this.buildAvoidList(session.role_track, session.difficulty, session.id);
    const generated = await this.ai.generateNextQuestion({
      role_track: session.role_track,
      difficulty: session.difficulty,
      turn_number: nextNumber,
      total_questions: session.total_questions,
      previous_turns: turns,
      language: input.language,
      ...avoid,
    });

    const evaluatedTurn = await this.repo.updateTurn(turn.id, changes);
    const nextTurn = await this.repo.createTurn({
      id: generateUuid(),
      session_id: session.id,
      turn_number: nextNumber,
      question_text: generated.question_text,
      question_topic: generated.question_topic,
      question_lang: input.language,
      expected_concepts_json: JSON.stringify(generated.expected_concepts),
    });
    const updated = await this.repo.updateSession(session.id, {
      current_question_index: nextNumber,
    });
    return { evaluated_turn: evaluatedTurn, next_turn: nextTurn, session: updated };
  }

  /**
   * Se llama cuando la pregunta aparece en pantalla. Guarda la hora de inicio la primera vez
   * y devuelve los segundos transcurridos, para que el temporizador sobreviva a recargas.
   */
  async startTurn(input: {
    principal: Principal;
    sessionId: string;
    turnId: string;
  }): Promise<{ started_at: string; elapsed_seconds: number }> {
    const session = await this.repo.requireOwnedSession(input.sessionId, input.principal);
    const turn = await this.repo.requireTurn(input.turnId);

    if (turn.session_id !== session.id) {
      throw new NotFoundError("Turn", input.turnId);
    }
    if (turn.answered_at) {
      throw new ConflictError("This turn has already been answered");
    }
    if (session.status === "blocked") {
      throw new ConflictError("Session has been blocked due to suspicious activity");
    }
    if (session.status === "abandoned") {
      throw new ConflictError("Session was discarded and can no longer be taken");
    }

    const started = await this.repo.startTurn(turn.id);
    if (!started) {
      throw new ConflictError("This turn has already been answered");
    }
    return {
      started_at: started.started_at,
      elapsed_seconds: Math.max(0, started.elapsed_seconds),
    };
  }

  async listSessions(who: Principal): Promise<InterviewSession[]> {
    return this.repo.listSessions(who);
  }

  /**
   * Lista las sesiones de candidatos que usaron el enlace del entrevistador.
   * Solo debe llamarse con el user_id de un entrevistador autenticado.
   */
  async listParticipants(interviewerId: string): Promise<InterviewSession[]> {
    return this.repo.listParticipants(interviewerId);
  }

  async getSessionWithTurns(sessionId: string, who: Principal): Promise<SessionWithTurns> {
    const session = await this.repo.requireOwnedSession(sessionId, who);
    const turns = await this.repo.listTurnsBySession(sessionId);
    return { session, turns };
  }

  async deleteSession(sessionId: string, who: Principal): Promise<void> {
    await this.repo.deleteSession(sessionId, who);
  }

  /**
   * Registra una infracción de anti-cheat (cambio de pestaña / pérdida de foco).
   * 1ª vez → solo warning. 2ª vez → status = blocked.
   * El contador vive en el servidor para que recargar no lo reinicie.
   */
  async reportCheat(
    sessionId: string,
    who: Principal
  ): Promise<{ warnings: number; blocked: boolean; session: InterviewSession }> {
    const session = await this.repo.requireOwnedSession(sessionId, who);

    if (session.status === "completed") {
      throw new ConflictError("Session is already completed");
    }
    if (session.status === "blocked") {
      return {
        warnings: session.cheat_warnings ?? 2,
        blocked: true,
        session,
      };
    }

    const nextWarnings = (session.cheat_warnings ?? 0) + 1;
    const blocked = nextWarnings >= 2;

    const updated = await this.repo.updateSession(sessionId, {
      cheat_warnings: nextWarnings,
      ...(blocked
        ? {
            status: "blocked" as const,
            executive_summary:
              session.executive_summary ??
              "Sesión bloqueada por actividad sospechosa (cambio de pestaña / pérdida de foco repetida).",
          }
        : {}),
    });

    return {
      warnings: nextWarnings,
      blocked,
      session: updated,
    };
  }

  /**
   * El candidato sale de la prueba sin terminarla → status = abandoned (Descartado).
   * Solo aplica si la sesión sigue in_progress.
   */
  async abandonSession(
    sessionId: string,
    who: Principal
  ): Promise<InterviewSession> {
    const session = await this.repo.requireOwnedSession(sessionId, who);

    if (session.status === "completed" || session.status === "blocked" || session.status === "abandoned") {
      return session;
    }

    // Opinión automática (sin llamar a la IA: debe ser instantánea porque el candidato ya se va).
    // Se guarda en español y se traduce a inglés al mostrarla/exportarla, igual que las demás.
    const turns = await this.repo.listTurnsBySession(sessionId);
    const answered = turns.filter((t) => t.answered_at !== null);
    const scores = answered
      .map((t) => t.turn_average_score)
      .filter((n): n is number => typeof n === "number");

    let progress: string;
    if (answered.length === 0) {
      progress = "No alcanzó a responder ninguna pregunta.";
    } else {
      progress = `Alcanzó a responder ${answered.length} de ${session.total_questions} preguntas`;
      if (scores.length > 0) {
        const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
        progress += ` (promedio parcial: ${avg.toFixed(1)}/10)`;
      }
      progress += ".";
    }

    const summary =
      "El participante decidió salir de la prueba antes de terminarla. " +
      "Pudo deberse a problemas del dispositivo, del navegador o de la conexión a internet (Wi-Fi), " +
      "pero no se puede confirmar el motivo. " +
      progress +
      " No hay información suficiente para evaluar su desempeño; " +
      "se recomienda contactarlo y ofrecerle una nueva oportunidad.";

    return this.repo.updateSession(sessionId, {
      status: "abandoned" as const,
      executive_summary: session.executive_summary ?? summary,
      summary_lang: "es" as const,
    });
  }

}
