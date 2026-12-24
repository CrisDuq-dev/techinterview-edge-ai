import type { Context } from "hono";
import type { Env } from "../types/env";
import { NetService } from "../services/NetService";
import { ValidationError } from "../utils/errors";

type Ctx = Context<{ Bindings: Env }>;

/** Tope de bytes de las pruebas de velocidad (suficiente para estimar, barato para el celular). */
const MAX_BYTES = 300_000;
const NO_CACHE = { "Cache-Control": "no-store, no-transform" };

/** Bytes aleatorios (no se comprimen, así la medición de bajada es honesta). */
function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let offset = 0; offset < length; offset += 65_536) {
    crypto.getRandomValues(out.subarray(offset, Math.min(offset + 65_536, length)));
  }
  return out;
}

export class NetController {
  /** Latencia: respuesta mínima. */
  ping(c: Ctx) {
    return c.json({ success: true, data: { t: Date.now() } }, 200, NO_CACHE);
  }

  /** Bajada: devuelve N bytes. */
  down(c: Ctx) {
    const requested = Number(c.req.query("bytes") ?? 200_000);
    const bytes = Number.isFinite(requested) ? Math.min(Math.max(Math.floor(requested), 1), MAX_BYTES) : 200_000;
    return new Response(randomBytes(bytes), {
      headers: { "Content-Type": "application/octet-stream", ...NO_CACHE },
    });
  }

  /** Subida: recibe el cuerpo y responde cuántos bytes llegaron. */
  async up(c: Ctx) {
    if (Number(c.req.header("Content-Length") ?? 0) > MAX_BYTES) {
      throw new ValidationError("Payload too large");
    }
    const body = await c.req.arrayBuffer();
    if (body.byteLength > MAX_BYTES) throw new ValidationError("Payload too large");
    return c.json({ success: true, data: { bytes: body.byteLength } }, 200, NO_CACHE);
  }

  /** Estado de la IA (comprobación compartida y con caché). */
  async ai(c: Ctx) {
    const force = c.req.query("force") === "1";
    const data = await new NetService(c.env).aiStatus(force);
    return c.json({ success: true, data }, 200, NO_CACHE);
  }
}
