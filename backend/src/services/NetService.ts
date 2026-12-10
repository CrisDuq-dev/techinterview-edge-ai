import type { Env } from "../types/env";
import { AIService } from "../ai/AIService";

/** Segundos que se reutiliza la última comprobación de la IA (compartida por todos los usuarios). */
const AI_TTL_SECONDS = 120;
/** Con "force" (un cliente vio un fallo real) se permite comprobar antes, pero no más seguido que esto. */
const AI_FORCE_TTL_SECONDS = 20;

export interface AiStatus {
  ok: boolean;
  /** Segundos desde la última comprobación real. */
  age: number;
}

/**
 * Estado de red/IA para el indicador de conexión de la app.
 * La IA se comprueba como máximo cada AI_TTL_SECONDS en todo el sistema (una fila en D1).
 */
export class NetService {
  constructor(private readonly env: Env) {}

  async aiStatus(force: boolean): Promise<AiStatus> {
    const ttl = force ? AI_FORCE_TTL_SECONDS : AI_TTL_SECONDS;

    const row = await this.env.DB
      .prepare(
        `SELECT ok, CAST(strftime('%s','now') AS INTEGER) - CAST(strftime('%s', checked_at) AS INTEGER) AS age
           FROM net_status WHERE key = 'ai'`
      )
      .first<{ ok: number; age: number }>();

    if (row && row.age >= 0 && row.age < ttl) {
      return { ok: row.ok === 1, age: row.age };
    }

    const ok = await new AIService(this.env.AI).ping();
    await this.env.DB
      .prepare(
        `INSERT INTO net_status (key, ok, checked_at) VALUES ('ai', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET ok = excluded.ok, checked_at = excluded.checked_at`
      )
      .bind(ok ? 1 : 0)
      .run();

    return { ok, age: 0 };
  }
}
