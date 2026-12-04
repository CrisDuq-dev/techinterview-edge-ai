import type { Context } from "hono";
import { OwnerRequiredError } from "./errors";

export const OWNER_HEADER = "X-Owner-Id";

// UUID (el navegador genera uno con crypto.randomUUID y lo guarda en localStorage).
const OWNER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Devuelve el id del navegador o null si falta o no tiene formato válido. */
export function getOwnerId(c: Context): string | null {
  const value = c.req.header(OWNER_HEADER);
  return value && OWNER_ID_PATTERN.test(value) ? value.toLowerCase() : null;
}

/** Igual que getOwnerId pero lanza 401 si no hay id válido. */
export function requireOwnerId(c: Context): string {
  const id = getOwnerId(c);
  if (!id) throw new OwnerRequiredError();
  return id;
}
