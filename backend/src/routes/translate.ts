import { Hono } from "hono";
import type { Env } from "../types/env";
import { TranslateController } from "../controllers/TranslateController";
import { translateRateLimit } from "../middleware/rateLimit";

const controller = new TranslateController();

/**
 * /api/v1/translate routes.
 */
export const translateRouter = new Hono<{ Bindings: Env }>();

translateRouter.post("/", translateRateLimit, (c) => controller.translate(c));
