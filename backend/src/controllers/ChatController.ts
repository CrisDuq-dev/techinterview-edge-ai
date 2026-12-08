import type { Context } from "hono";
import { z } from "zod";
import type { Env } from "../types/env";
import { ChatService } from "../services/ChatService";
import { TechiService } from "../services/TechiService";
import { requireUser } from "../middleware/auth";
import { requireOwnerId } from "../utils/owner";
import { ValidationError } from "../utils/errors";

type Ctx = Context<{ Bindings: Env }>;

const RequestSchema = z.object({
  token: z.string().min(8).max(32),
  name: z.string().trim().min(1).max(40),
});

const BodySchema = z.object({
  body: z.string().max(2000),
});

const AskSchema = z.object({
  token: z.string().min(8).max(32),
  message: z.string().trim().min(1).max(500),
  lang: z.enum(["es", "en"]).optional().default("es"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(800),
      })
    )
    .max(10)
    .optional()
    .default([]),
});

function fail(error: z.ZodError): never {
  throw new ValidationError(error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
}

function afterParam(c: Ctx): number {
  const n = Number(c.req.query("after") ?? 0);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function threadId(c: Ctx): string {
  const id = c.req.param("id");
  if (!id || id.length > 64) throw new ValidationError("Invalid chat id");
  return id;
}

export class ChatController {
  private service(c: Ctx): ChatService {
    return new ChatService(c.env.DB);
  }

  // ── TECHI (IA) ──

  async ask(c: Ctx) {
    const parsed = AskSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) fail(parsed.error);
    const reply = await new TechiService(c.env).ask(parsed.data);
    return c.json({ success: true, data: { reply } });
  }

  // ── Participante ──

  async request(c: Ctx) {
    const ownerId = requireOwnerId(c);
    const parsed = RequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) fail(parsed.error);
    const data = await this.service(c).request(parsed.data.token, ownerId, parsed.data.name);
    return c.json({ success: true, data });
  }

  async poll(c: Ctx) {
    const ownerId = requireOwnerId(c);
    const data = await this.service(c).participantPoll(threadId(c), ownerId, afterParam(c));
    return c.json({ success: true, data });
  }

  async send(c: Ctx) {
    const ownerId = requireOwnerId(c);
    const parsed = BodySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) fail(parsed.error);
    const data = await this.service(c).participantSend(threadId(c), ownerId, parsed.data.body);
    return c.json({ success: true, data });
  }

  async remove(c: Ctx) {
    const ownerId = requireOwnerId(c);
    const data = await this.service(c).participantDelete(threadId(c), ownerId);
    return c.json({ success: true, data });
  }

  async close(c: Ctx) {
    const ownerId = requireOwnerId(c);
    const data = await this.service(c).participantClose(threadId(c), ownerId);
    return c.json({ success: true, data });
  }

  // ── Entrevistador ──

  async inbox(c: Ctx) {
    const { user } = await requireUser(c);
    const threads = await this.service(c).inbox(user);
    return c.json({ success: true, data: { threads } });
  }

  async accept(c: Ctx) {
    const { user } = await requireUser(c);
    const data = await this.service(c).accept(user, threadId(c));
    return c.json({ success: true, data });
  }

  async decline(c: Ctx) {
    const { user } = await requireUser(c);
    const data = await this.service(c).decline(user, threadId(c));
    return c.json({ success: true, data });
  }

  async interviewerMessages(c: Ctx) {
    const { user } = await requireUser(c);
    const data = await this.service(c).interviewerMessages(user, threadId(c), afterParam(c));
    return c.json({ success: true, data });
  }

  async interviewerSend(c: Ctx) {
    const { user } = await requireUser(c);
    const parsed = BodySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) fail(parsed.error);
    const data = await this.service(c).interviewerSend(user, threadId(c), parsed.data.body);
    return c.json({ success: true, data });
  }

  async interviewerClose(c: Ctx) {
    const { user } = await requireUser(c);
    const data = await this.service(c).interviewerClose(user, threadId(c));
    return c.json({ success: true, data });
  }
}
