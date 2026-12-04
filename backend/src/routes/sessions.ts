import { Hono } from "hono";
import type { Env } from "../types/env";
import { SessionController } from "../controllers/SessionController";
import { aiRateLimit } from "../middleware/rateLimit";

const controller = new SessionController();

/**
 * /api/v1/sessions routes.
 */
export const sessionsRouter = new Hono<{ Bindings: Env }>();

sessionsRouter.post("/", aiRateLimit, (c) => controller.create(c));
sessionsRouter.get("/", (c) => controller.list(c));
// Ruta específica antes de /:sessionId para que no la capture el parámetro.
sessionsRouter.get("/participants", (c) => controller.listParticipants(c));
sessionsRouter.get("/:sessionId", (c) => controller.get(c));
sessionsRouter.delete("/:sessionId", (c) => controller.remove(c));
sessionsRouter.post("/:sessionId/turns/:turnId/start", (c) => controller.start(c));
sessionsRouter.post("/:sessionId/turns/:turnId/answer", aiRateLimit, (c) => controller.answer(c));
sessionsRouter.post("/:sessionId/cheat", (c) => controller.reportCheat(c));
sessionsRouter.post("/:sessionId/abandon", (c) => controller.abandon(c));
