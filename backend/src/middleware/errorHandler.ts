import type { Context } from "hono";
import { RateLimitError, toErrorResponse } from "../utils/errors";

/**
 * Manejador global de errores de Hono (se registra con `app.onError`).
 *
 * Importante: en Hono v4 los errores lanzados por las rutas NO llegan a un `try/catch`
 * dentro de un middleware; Hono los envía a `app.onError`. Por eso este es un onError
 * y no un middleware: así AppError (400/401/404/409/429...) llega al navegador como JSON
 * con su código, y solo los errores inesperados se muestran como 500.
 */
export function errorHandler(err: Error, c: Context): Response {
  const { status, body } = toErrorResponse(err);

  if (err instanceof RateLimitError) {
    c.header("Retry-After", String(err.retryAfterSeconds));
  }

  return c.json(body, status as 400);
}
