/**
 * Acceso a datos de la tabla invites.
 * Un entrevistador tiene como máximo un invite activo (UNIQUE en user_id).
 * El enlace caduca a los 30 minutos (expires_at).
 */
export interface InviteRow {
  token: string;
  user_id: string;
  is_active: number;
  created_at: string;
  updated_at: string;
  role_track: string | null;
  difficulty: string | null;
  total_questions: number | null;
  time_limit_seconds: number | null;
  /** ISO-like datetime from SQLite; null = sin caducidad (legado). */
  expires_at: string | null;
}

export interface InviteConfig {
  role_track: string;
  difficulty: string;
  total_questions: number;
  time_limit_seconds: number | null;
}

/** Minutos de validez del enlace desde create / regenerate / saveConfig. */
export const INVITE_TTL_MINUTES = 30;

export class InviteRepository {
  constructor(private readonly db: D1Database) {}

  async findByToken(token: string): Promise<InviteRow | null> {
    return this.db
      .prepare(`SELECT * FROM invites WHERE token = ? AND is_active = 1`)
      .bind(token)
      .first<InviteRow>();
  }

  async findByUserId(userId: string): Promise<InviteRow | null> {
    return this.db
      .prepare(`SELECT * FROM invites WHERE user_id = ?`)
      .bind(userId)
      .first<InviteRow>();
  }

  async create(token: string, userId: string): Promise<InviteRow> {
    const modifier = `+${INVITE_TTL_MINUTES} minutes`;
    const row = await this.db
      .prepare(
        `INSERT INTO invites (token, user_id, is_active, expires_at)
         VALUES (?, ?, 1, datetime('now', ?))
         RETURNING *`
      )
      .bind(token, userId, modifier)
      .first<InviteRow>();

    if (!row) throw new Error("Failed to create invite");
    return row;
  }

  /** Regenera el token (invalida el anterior) y reinicia la caducidad. Mantiene la config. */
  async regenerate(userId: string, newToken: string): Promise<InviteRow> {
    const modifier = `+${INVITE_TTL_MINUTES} minutes`;
    // El token anterior se guarda en el historial (solo sirve para contactar al entrevistador por chat)
    const [, updated] = await this.db.batch<InviteRow>([
      this.db
        .prepare(
          `INSERT INTO invite_token_history (token, user_id)
           SELECT token, user_id FROM invites WHERE user_id = ?
           ON CONFLICT(token) DO NOTHING`
        )
        .bind(userId),
      this.db
        .prepare(
          `UPDATE invites
              SET token = ?,
                  is_active = 1,
                  expires_at = datetime('now', ?),
                  updated_at = datetime('now')
            WHERE user_id = ?
            RETURNING *`
        )
        .bind(newToken, modifier, userId),
    ]);

    const row = updated.results?.[0];
    if (!row) throw new Error("Failed to regenerate invite");
    return row;
  }

  /** Guarda la configuración de la prueba y reinicia la ventana de 30 minutos. */
  async updateConfig(userId: string, config: InviteConfig): Promise<InviteRow> {
    const modifier = `+${INVITE_TTL_MINUTES} minutes`;
    const row = await this.db
      .prepare(
        `UPDATE invites
            SET role_track = ?,
                difficulty = ?,
                total_questions = ?,
                time_limit_seconds = ?,
                expires_at = datetime('now', ?),
                updated_at = datetime('now')
          WHERE user_id = ?
          RETURNING *`
      )
      .bind(
        config.role_track,
        config.difficulty,
        config.total_questions,
        config.time_limit_seconds,
        modifier,
        userId
      )
      .first<InviteRow>();

    if (!row) throw new Error("Failed to update invite config");
    return row;
  }

  async deactivate(userId: string): Promise<void> {
    await this.db
      .prepare(
        `UPDATE invites SET is_active = 0, updated_at = datetime('now') WHERE user_id = ?`
      )
      .bind(userId)
      .run();
  }
}
