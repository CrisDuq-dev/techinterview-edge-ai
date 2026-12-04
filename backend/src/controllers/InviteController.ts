import type { Context } from "hono";
import { z } from "zod";
import type { Env } from "../types/env";
import { InviteService } from "../services/InviteService";
import { requireUser } from "../middleware/auth";
import { ValidationError } from "../utils/errors";

type Ctx = Context<{ Bindings: Env }>;

const ConfigSchema = z.object({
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
});

export class InviteController {
  private service(c: Ctx): InviteService {
    return new InviteService(c.env.DB);
  }

  async get(c: Ctx) {
    const { user } = await requireUser(c);
    const invite = await this.service(c).getOrCreate(user);
    return c.json({ success: true, data: invite });
  }

  async regenerate(c: Ctx) {
    const { user } = await requireUser(c);
    const invite = await this.service(c).regenerate(user);
    return c.json({ success: true, data: invite });
  }

  async saveConfig(c: Ctx) {
    const { user } = await requireUser(c);
    const body = await c.req.json().catch(() => null);
    const parsed = ConfigSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
      );
    }

    const invite = await this.service(c).saveConfig(user, {
      role_track: parsed.data.role_track,
      difficulty: parsed.data.difficulty,
      total_questions: parsed.data.total_questions,
      time_limit_seconds: parsed.data.time_limit_seconds ?? null,
    });

    return c.json({ success: true, data: invite });
  }

  async resolve(c: Ctx) {
    const token = c.req.param("token");
    if (!token) throw new ValidationError("token is required");

    const result = await this.service(c).resolveToken(token);
    return c.json({
      success: true,
      data: {
        valid: true,
        interviewer_id: result.interviewerId,
        config: result.config,
      },
    });
  }
}
