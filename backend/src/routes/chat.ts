import { Hono } from "hono";
import type { Env } from "../types/env";
import { ChatController } from "../controllers/ChatController";
import { chatRequestRateLimit, chatSendRateLimit, techiRateLimit } from "../middleware/rateLimit";

const controller = new ChatController();

/**
 * /api/v1/chat
 *  - TECHI (IA) y chat con el entrevistador para participantes con enlace de invitación.
 *  - /interviewer/*: panel del entrevistador (requiere sesión iniciada).
 * Las rutas de consulta periódica (poll / inbox / messages) no usan limitador: cada petición
 * del limitador escribiría en D1 y duplicaría el trabajo.
 */
export const chatRouter = new Hono<{ Bindings: Env }>();

// TECHI (IA)
chatRouter.post("/ask", techiRateLimit, (c) => controller.ask(c));

// Participante
chatRouter.post("/threads", chatRequestRateLimit, (c) => controller.request(c));
chatRouter.get("/threads/:id/poll", (c) => controller.poll(c));
chatRouter.post("/threads/:id/messages", chatSendRateLimit, (c) => controller.send(c));
chatRouter.post("/threads/:id/close", (c) => controller.close(c));
chatRouter.post("/threads/:id/delete", (c) => controller.remove(c));

// Entrevistador
chatRouter.get("/interviewer/inbox", (c) => controller.inbox(c));
chatRouter.post("/interviewer/threads/:id/accept", (c) => controller.accept(c));
chatRouter.post("/interviewer/threads/:id/decline", (c) => controller.decline(c));
chatRouter.get("/interviewer/threads/:id/messages", (c) => controller.interviewerMessages(c));
chatRouter.post("/interviewer/threads/:id/messages", chatSendRateLimit, (c) => controller.interviewerSend(c));
chatRouter.post("/interviewer/threads/:id/close", (c) => controller.interviewerClose(c));
