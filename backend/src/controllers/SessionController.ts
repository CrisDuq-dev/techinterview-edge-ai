import type { Context } from "hono";
import { z } from "zod";
import { InterviewService } from "../services/InterviewService";
import type { Env } from "../types/env";
import { ValidationError } from "../utils/errors";
import { getPrincipal, requireUser } from "../middleware/auth";

/** Los conceptos esperados son la clave de evaluación: nunca salen del servidor. */
const hide = <T extends object>(t: T): T => ({ ...t, expected_concepts_json: "[]" });

const LanguageSchema = z.enum(["es", "en"]).optional().default("es");

const CreateSessionSchema = z.object({
  candidate_name: z.string().min(1).max(120),
  role_track: z.enum([
    "Backend Node.js",
    "SQL & Bases de Datos",
    "Frontend React",
    "Arquitectura Cloud & Edge",
    "Python & Data Engineering",
    "QA & Pruebas de Software",
  ]),
  difficulty: z.enum(["Junior", "Mid", "Senior"]),
  total_questions: z.union([z.literal(3), z.literal(5), z.literal(7)]),
  time_limit_seconds: z
    .union([z.literal(180), z.literal(300), z.null()])
    .optional()
    .default(null),
  language: LanguageSchema,
  /** Token del enlace de invitación del entrevistador (opcional). */
  invite_token: z.string().min(8).max(32).optional(),
});

const AnswerSchema = z.object({
  candidate_answer: z.string().max(8000),
  time_taken_seconds: z.number().int().min(0).max(3600).optional().nullable(),
  language: LanguageSchema,
});

/**
 * HTTP controller: validates input with Zod, delegates to InterviewService,
 * returns consistent { success, data } envelopes.
 */
export class SessionController {
  private service(c: Context<{ Bindings: Env }>): InterviewService {
    return new InterviewService(c.env);
  }

  async create(c: Context<{ Bindings: Env }>) {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateSessionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
      );
    }

    const result = await this.service(c).createSession({
      principal: await getPrincipal(c),
      candidate_name: parsed.data.candidate_name,
      role_track: parsed.data.role_track,
      difficulty: parsed.data.difficulty,
      total_questions: parsed.data.total_questions,
      time_limit_seconds: parsed.data.time_limit_seconds ?? null,
      language: parsed.data.language,
      invite_token: parsed.data.invite_token,
    });

    return c.json({ success: true, data: { ...result, current_turn: hide(result.current_turn) } }, 201);
  }

  async answer(c: Context<{ Bindings: Env }>) {
    const sessionId = c.req.param("sessionId");
    const turnId = c.req.param("turnId");

    if (!sessionId || !turnId) {
      throw new ValidationError("sessionId and turnId are required");
    }

    const body = await c.req.json().catch(() => null);
    const parsed = AnswerSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
      );
    }

    const result = await this.service(c).submitAnswer({
      principal: await getPrincipal(c),
      sessionId,
      turnId,
      candidate_answer: parsed.data.candidate_answer,
      time_taken_seconds: parsed.data.time_taken_seconds,
      language: parsed.data.language,
    });

    return c.json({
      success: true,
      data: {
        ...result,
        evaluated_turn: hide(result.evaluated_turn),
        next_turn: result.next_turn && hide(result.next_turn),
      },
    });
  }

  async list(c: Context<{ Bindings: Env }>) {
    const sessions = await this.service(c).listSessions(await getPrincipal(c));
    return c.json({ success: true, data: sessions });
  }

  /**
   * GET /api/v1/sessions/participants
   * Solo para entrevistadores: lista las sesiones de candidatos que usaron su enlace.
   */
  async listParticipants(c: Context<{ Bindings: Env }>) {
    const { user } = await requireUser(c);
    const sessions = await this.service(c).listParticipants(user.id);
    return c.json({ success: true, data: sessions });
  }

  async get(c: Context<{ Bindings: Env }>) {
    const sessionId = c.req.param("sessionId");
    if (!sessionId) {
      throw new ValidationError("sessionId is required");
    }
    const result = await this.service(c).getSessionWithTurns(
      sessionId,
      await getPrincipal(c)
    );
    return c.json({ success: true, data: { ...result, turns: result.turns.map(hide) } });
  }

  async remove(c: Context<{ Bindings: Env }>) {
    const sessionId = c.req.param("sessionId");
    if (!sessionId) {
      throw new ValidationError("sessionId is required");
    }
    await this.service(c).deleteSession(sessionId, await getPrincipal(c));
    return c.json({ success: true, data: { deleted: true } });
  }

  async start(c: Context<{ Bindings: Env }>) {
    const sessionId = c.req.param("sessionId");
    const turnId = c.req.param("turnId");
    if (!sessionId || !turnId) {
      throw new ValidationError("sessionId and turnId are required");
    }
    const result = await this.service(c).startTurn({
      principal: await getPrincipal(c),
      sessionId,
      turnId,
    });
    return c.json({ success: true, data: result });
  }

  /**
   * POST /api/v1/sessions/:sessionId/cheat
   * El candidato reporta una infracción de anti-cheat (cambio de pestaña, etc.).
   */
  async reportCheat(c: Context<{ Bindings: Env }>) {
    const sessionId = c.req.param("sessionId");
    if (!sessionId) {
      throw new ValidationError("sessionId is required");
    }
    const result = await this.service(c).reportCheat(
      sessionId,
      await getPrincipal(c)
    );
    return c.json({ success: true, data: result });
  }
  /**
   * POST /api/v1/sessions/:sessionId/abandon
   * Candidato sale sin terminar → Descartado.
   */
  async abandon(c: Context<{ Bindings: Env }>) {
    const sessionId = c.req.param("sessionId");
    if (!sessionId) throw new ValidationError("sessionId is required");
    const session = await this.service(c).abandonSession(
      sessionId,
      await getPrincipal(c)
    );
    return c.json({ success: true, data: { session } });
  }

}
