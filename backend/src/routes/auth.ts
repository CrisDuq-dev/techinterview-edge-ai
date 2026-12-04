import { Hono } from "hono";
import type { Env } from "../types/env";
import { AuthController } from "../controllers/AuthController";

const controller = new AuthController();

/**
 * /api/v1/auth routes.
 */
export const authRouter = new Hono<{ Bindings: Env }>();

authRouter.post("/register", (c) => controller.register(c));
authRouter.post("/login", (c) => controller.login(c));
authRouter.post("/logout", (c) => controller.logout(c));
authRouter.get("/me", (c) => controller.me(c));
authRouter.post("/recover", (c) => controller.recover(c));
authRouter.post("/change-password", (c) => controller.changePassword(c));
authRouter.post("/recovery-code", (c) => controller.regenerateRecoveryCode(c));
