import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Env } from "../types/env";
import type { Principal, UserRow } from "../types/domain";
import { AuthService } from "../services/AuthService";
import { UnauthorizedError } from "../utils/errors";
import { requireOwnerId } from "../utils/owner";

type Ctx = Context<{ Bindings: Env }>;

export const SESSION_COOKIE = "ti_session";

const isHttps = (c: Ctx) => new URL(c.req.url).protocol === "https:";

/**
 * Cookie de sesión: HttpOnly (el JavaScript de la página no puede leerla), SameSite=Lax
 * (no se envía en peticiones POST desde otros sitios) y Secure cuando se usa https.
 */
export function setSessionCookie(c: Ctx, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttps(c),
    sameSite: "Lax",
    path: "/",
    // Sin maxAge = cookie de sesión: el navegador la borra al cerrarse del todo.
    // (El servidor sigue venciendo la sesión a los SESSION_TTL_SECONDS.)
  });
}

export function clearSessionCookie(c: Ctx): void {
  deleteCookie(c, SESSION_COOKIE, { path: "/", secure: isHttps(c) });
}

export interface CurrentUser {
  user: UserRow;
  tokenHash: string;
  token: string;
}

/** Cuenta que hace la petición, o null si no inició sesión (o la sesión venció). */
export async function getCurrentUser(c: Ctx): Promise<CurrentUser | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;

  const found = await new AuthService(c.env.DB).userForToken(token);
  return found ? { ...found, token } : null;
}

/** Igual que getCurrentUser pero responde 401 si no hay sesión. */
export async function requireUser(c: Ctx): Promise<CurrentUser> {
  const current = await getCurrentUser(c);
  if (!current) throw new UnauthorizedError();
  return current;
}

/** Quién pide: el navegador (obligatorio) y la cuenta (si inició sesión). */
export async function getPrincipal(c: Ctx): Promise<Principal> {
  const ownerId = requireOwnerId(c);
  const current = await getCurrentUser(c);
  return { ownerId, userId: current?.user.id ?? null };
}
