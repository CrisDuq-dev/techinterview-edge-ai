import { Hono } from "hono";
import type { Env } from "../types/env";
import { NetController } from "../controllers/NetController";

import { netAiRateLimit } from "../middleware/rateLimit";

const controller = new NetController();

/**
 * /api/v1/net — datos para el indicador de conexión (ping, bajada, subida y estado de la IA).
 * Son respuestas pequeñas y sin sesión; el tamaño de las pruebas está acotado en el controlador.
 */
export const netRouter = new Hono<{ Bindings: Env }>();

netRouter.get("/ping", (c) => controller.ping(c));
netRouter.get("/down", (c) => controller.down(c));
netRouter.post("/up", (c) => controller.up(c));
netRouter.get("/ai", netAiRateLimit, (c) => controller.ai(c));
