import type { Context, Next } from "hono";
import type { Env } from "../types/env";
import { RateLimitError } from "../utils/errors";
import { getOwnerId } from "../utils/owner";

type Ctx = Context<{ Bindings: Env }>;

export interface RateRule {
  /** Nombre del contador. Dos reglas con el mismo scope comparten contador. */
  scope: string;
  /** Duración de la ventana en segundos. */
  windowSeconds: number;
  /** Máximo de peticiones por ventana (0 o menos = regla desactivada). */
  limit: number | ((c: Ctx) => number);
  /** A quién se le cuenta (IP, navegador...). null = la regla no aplica a esta petición. */
  subject: (c: Ctx) => string | null;
}

export const byIp = (c: Ctx): string => c.req.header("CF-Connecting-IP") ?? "local";
export const byOwner = (c: Ctx): string | null => getOwnerId(c);

const CLEANUP_PROBABILITY = 0.01;

/** Regla ya resuelta (con el sujeto calculado): sirve también para rutas que leen el cuerpo antes. */
export interface ResolvedRule {
  scope: string;
  windowSeconds: number;
  limit: number;
  subject: string | null;
}

/**
 * Cuenta la petición en cada regla y lanza 429 (con Retry-After) si alguna se supera.
 * Si D1 falla, deja pasar (y lo registra): el limitador nunca debe tumbar la app.
 */
export async function enforceRateLimits(c: Ctx, rules: ResolvedRule[]): Promise<void> {
  const nowSec = Math.floor(Date.now() / 1000);

  try {
    for (const rule of rules) {
      if (rule.subject === null || !(rule.limit > 0)) continue;

      const bucket = Math.floor(nowSec / rule.windowSeconds);
      const row = await c.env.DB.prepare(
        `INSERT INTO rate_limits (bucket_key, count, expires_at)
         VALUES (?, 1, ?)
         ON CONFLICT(bucket_key) DO UPDATE SET count = count + 1
         RETURNING count`
      )
        .bind(`${rule.scope}|${rule.subject}|${bucket}`, (bucket + 2) * rule.windowSeconds)
        .first<{ count: number }>();

      if (row && row.count > rule.limit) {
        const retryAfter = Math.max(1, (bucket + 1) * rule.windowSeconds - nowSec);
        c.header("Retry-After", String(retryAfter));
        throw new RateLimitError(retryAfter);
      }
    }

    if (Math.random() < CLEANUP_PROBABILITY) {
      await c.env.DB.prepare(`DELETE FROM rate_limits WHERE expires_at < ?`)
        .bind(nowSec)
        .run();
    }
  } catch (err) {
    if (err instanceof RateLimitError) throw err;
    console.error("[rateLimit] error del limitador, se deja pasar la petición:", err);
  }
}

/** Limitador como middleware de Hono (las reglas calculan su sujeto desde la petición). */
export function rateLimit(rules: RateRule[]) {
  return async (c: Ctx, next: Next): Promise<Response | void> => {
    await enforceRateLimits(
      c,
      rules.map((rule) => ({
        scope: rule.scope,
        windowSeconds: rule.windowSeconds,
        limit: typeof rule.limit === "function" ? rule.limit(c) : rule.limit,
        subject: rule.subject(c),
      }))
    );
    await next();
  };
}

const TEN_MINUTES = 600;

/** Tope diario global opcional (variable AI_DAILY_LIMIT), compartido por todo lo que usa IA. */
const dailyCap: RateRule = {
  scope: "global-day",
  windowSeconds: 86_400,
  limit: (c) => Number(c.env.AI_DAILY_LIMIT ?? 0) || 0,
  subject: () => "all",
};

/** Crear entrevista y enviar respuestas (cada una usa la IA, es lo más costoso). */
export const aiRateLimit = rateLimit([
  { scope: "ai-owner", windowSeconds: TEN_MINUTES, limit: 60, subject: byOwner },
  { scope: "ai-ip", windowSeconds: TEN_MINUTES, limit: 200, subject: byIp },
  dailyCap,
]);

/** Traducción de contenido (también usa IA). */
export const translateRateLimit = rateLimit([
  { scope: "tr-owner", windowSeconds: TEN_MINUTES, limit: 60, subject: byOwner },
  { scope: "tr-ip", windowSeconds: TEN_MINUTES, limit: 200, subject: byIp },
  dailyCap,
]);

/** TECHI: preguntas a la IA (más baratas que una entrevista, pero también usan IA). */
export const techiRateLimit = rateLimit([
  { scope: "techi-owner", windowSeconds: TEN_MINUTES, limit: 30, subject: byOwner },
  { scope: "techi-ip", windowSeconds: TEN_MINUTES, limit: 100, subject: byIp },
  dailyCap,
]);

/** Chat: pedir hablar con el entrevistador. */
export const chatRequestRateLimit = rateLimit([
  { scope: "chat-req-owner", windowSeconds: TEN_MINUTES, limit: 10, subject: byOwner },
  { scope: "chat-req-ip", windowSeconds: TEN_MINUTES, limit: 40, subject: byIp },
]);

/** Chat: enviar mensajes (participante y entrevistador). */
export const chatSendRateLimit = rateLimit([
  { scope: "chat-send-owner", windowSeconds: 60, limit: 30, subject: byOwner },
  { scope: "chat-send-ip", windowSeconds: 60, limit: 90, subject: byIp },
]);

/** Comprobación de la IA (endpoint público). */
export const netAiRateLimit = rateLimit([
  { scope: "net-ai-ip", windowSeconds: TEN_MINUTES, limit: 30, subject: byIp },
]);
