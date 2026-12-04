import { Hono } from "hono";
import type { Env } from "../types/env";
import { InviteController } from "../controllers/InviteController";

const controller = new InviteController();

export const invitesRouter = new Hono<{ Bindings: Env }>();

invitesRouter.get("/", (c) => controller.get(c));
invitesRouter.post("/regenerate", (c) => controller.regenerate(c));
invitesRouter.put("/config", (c) => controller.saveConfig(c));
invitesRouter.get("/resolve/:token", (c) => controller.resolve(c));
