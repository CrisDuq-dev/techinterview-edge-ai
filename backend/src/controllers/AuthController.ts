import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import type { Env } from "../types/env";
import { AuthService, toAuthUser } from "../services/AuthService";
import {
  SESSION_COOKIE,
  clearSessionCookie,
  getCurrentUser,
  requireUser,
  setSessionCookie,
} from "../middleware/auth";
import { enforceRateLimits } from "../middleware/rateLimit";
import { ValidationError } from "../utils/errors";
import { getOwnerId } from "../utils/owner";

type Ctx = Context<{ Bindings: Env }>;

const FIFTEEN_MIN = 900;
const ONE_HOUR = 3600;

const UsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,30}$/, "3-30 characters: letters, numbers, dot, dash or underscore");

// Máximo 128 para que nadie nos mande contraseñas gigantes solo para gastar CPU.
const PasswordSchema = z.string().min(8, "At least 8 characters").max(128);

const RegisterSchema = z
  .object({
    account_type: z.enum(["interviewer", "practice"]),
    display_name: z.string().trim().min(2).max(80),
    company: z.string().trim().max(80).nullish(),
    username: UsernameSchema,
    password: PasswordSchema,
    password_confirm: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.password_confirm) {
      ctx.addIssue({ code: "custom", path: ["password_confirm"], message: "Passwords do not match" });
    }
    if (v.account_type === "interviewer" && (v.company ?? "").trim().length < 2) {
      ctx.addIssue({ code: "custom", path: ["company"], message: "Company is required" });
    }
  });

const LoginSchema = z.object({
  username: UsernameSchema,
  password: z.string().min(1).max(128),
});

const RecoverSchema = z
  .object({
    username: UsernameSchema,
    recovery_code: z.string().min(10).max(40),
    new_password: PasswordSchema,
    new_password_confirm: z.string(),
  })
  .refine((v) => v.new_password === v.new_password_confirm, {
    path: ["new_password_confirm"],
    message: "Passwords do not match",
  });

const ChangePasswordSchema = z
  .object({
    current_password: z.string().min(1).max(128),
    new_password: PasswordSchema,
    new_password_confirm: z.string(),
  })
  .refine((v) => v.new_password === v.new_password_confirm, {
    path: ["new_password_confirm"],
    message: "Passwords do not match",
  });

const RegenerateSchema = z.object({ password: z.string().min(1).max(128) });

async function parse<T extends z.ZodTypeAny>(c: Ctx, schema: T): Promise<z.infer<T>> {
  const body = await c.req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
    );
  }
  return parsed.data;
}

const clientIp = (c: Ctx) => c.req.header("CF-Connecting-IP") ?? "local";

export class AuthController {
  private service(c: Ctx) {
    return new AuthService(c.env.DB);
  }

  /** Las respuestas con datos de cuenta o códigos nunca deben quedar en caché. */
  private noStore(c: Ctx) {
    c.header("Cache-Control", "no-store");
  }

  async register(c: Ctx) {
    this.noStore(c);
    const input = await parse(c, RegisterSchema);

    await enforceRateLimits(c, [
      { scope: "register-ip", windowSeconds: ONE_HOUR, limit: 10, subject: clientIp(c) },
    ]);

    const result = await this.service(c).register({
      account_type: input.account_type,
      display_name: input.display_name,
      company: input.company?.trim() || null,
      username: input.username,
      password: input.password,
      ownerId: getOwnerId(c),
    });

    setSessionCookie(c, result.token);
    return c.json(
      { success: true, data: { user: result.user, recovery_code: result.recovery_code } },
      201
    );
  }

  async login(c: Ctx) {
    this.noStore(c);
    const input = await parse(c, LoginSchema);
    const ip = clientIp(c);

    // Se cuenta ANTES de calcular el hash: frena adivinar contraseñas y también el abuso de CPU.
    await enforceRateLimits(c, [
      { scope: "login-user", windowSeconds: FIFTEEN_MIN, limit: 8, subject: `${input.username}|${ip}` },
      { scope: "login-ip", windowSeconds: FIFTEEN_MIN, limit: 40, subject: ip },
    ]);

    const result = await this.service(c).login({
      username: input.username,
      password: input.password,
      ownerId: getOwnerId(c),
    });

    setSessionCookie(c, result.token);
    return c.json({ success: true, data: { user: result.user } });
  }

  async logout(c: Ctx) {
    this.noStore(c);
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await this.service(c).logout(token);
    clearSessionCookie(c);
    return c.json({ success: true, data: { logged_out: true } });
  }

  /** Devuelve la cuenta actual o null (no es un error no haber iniciado sesión). */
  async me(c: Ctx) {
    this.noStore(c);
    const current = await getCurrentUser(c);
    return c.json({
      success: true,
      data: { user: current ? toAuthUser(current.user) : null },
    });
  }

  async recover(c: Ctx) {
    this.noStore(c);
    const input = await parse(c, RecoverSchema);
    const ip = clientIp(c);

    await enforceRateLimits(c, [
      { scope: "recover-user", windowSeconds: ONE_HOUR, limit: 5, subject: `${input.username}|${ip}` },
      { scope: "recover-ip", windowSeconds: ONE_HOUR, limit: 20, subject: ip },
    ]);

    const result = await this.service(c).recover({
      username: input.username,
      recovery_code: input.recovery_code,
      new_password: input.new_password,
      ownerId: getOwnerId(c),
    });

    setSessionCookie(c, result.token);
    return c.json({
      success: true,
      data: { user: result.user, recovery_code: result.recovery_code },
    });
  }

  async changePassword(c: Ctx) {
    this.noStore(c);
    const current = await requireUser(c);
    const input = await parse(c, ChangePasswordSchema);

    await enforceRateLimits(c, [
      { scope: "security-user", windowSeconds: ONE_HOUR, limit: 10, subject: current.user.id },
    ]);

    await this.service(c).changePassword({
      user: current.user,
      currentTokenHash: current.tokenHash,
      current_password: input.current_password,
      new_password: input.new_password,
    });
    return c.json({ success: true, data: { changed: true } });
  }

  async regenerateRecoveryCode(c: Ctx) {
    this.noStore(c);
    const current = await requireUser(c);
    const input = await parse(c, RegenerateSchema);

    await enforceRateLimits(c, [
      { scope: "security-user", windowSeconds: ONE_HOUR, limit: 10, subject: current.user.id },
    ]);

    const code = await this.service(c).regenerateRecoveryCode({
      user: current.user,
      password: input.password,
    });
    return c.json({ success: true, data: { recovery_code: code } });
  }
}
