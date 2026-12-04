import type { UserRow } from "../types/domain";

export interface NewUser {
  id: string;
  username: string;
  display_name: string;
  role: UserRow["role"];
  company: string | null;
  password_hash: string;
  password_salt: string;
  password_iterations: number;
  recovery_hash: string;
}

export class UserRepository {
  constructor(private readonly db: D1Database) {}

  async findByUsername(username: string): Promise<UserRow | null> {
    return this.db
      .prepare(`SELECT * FROM users WHERE username = ?`)
      .bind(username)
      .first<UserRow>();
  }

  async create(user: NewUser): Promise<UserRow> {
    const row = await this.db
      .prepare(
        `INSERT INTO users
          (id, username, display_name, role, company,
           password_hash, password_salt, password_iterations, recovery_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING *`
      )
      .bind(
        user.id,
        user.username,
        user.display_name,
        user.role,
        user.company,
        user.password_hash,
        user.password_salt,
        user.password_iterations,
        user.recovery_hash
      )
      .first<UserRow>();
    if (!row) throw new Error("Failed to create user");
    return row;
  }

  async updatePassword(
    id: string,
    record: { hash: string; salt: string; iterations: number }
  ): Promise<void> {
    await this.db
      .prepare(
        `UPDATE users
            SET password_hash = ?, password_salt = ?, password_iterations = ?
          WHERE id = ?`
      )
      .bind(record.hash, record.salt, record.iterations, id)
      .run();
  }

  async updateRecoveryHash(id: string, recoveryHash: string): Promise<void> {
    await this.db
      .prepare(`UPDATE users SET recovery_hash = ? WHERE id = ?`)
      .bind(recoveryHash, id)
      .run();
  }

  // ─── Sesiones de inicio de sesión ─────────────────────

  async createAuthSession(tokenHash: string, userId: string, expiresAt: number): Promise<void> {
    await this.db
      .prepare(`INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`)
      .bind(tokenHash, userId, expiresAt)
      .run();
  }

  /** Usuario dueño de un token vigente (o null si no existe o ya venció). */
  async findUserByTokenHash(tokenHash: string, nowSec: number): Promise<UserRow | null> {
    return this.db
      .prepare(
        `SELECT u.* FROM auth_sessions s
           JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ? AND s.expires_at > ?`
      )
      .bind(tokenHash, nowSec)
      .first<UserRow>();
  }

  async deleteAuthSession(tokenHash: string): Promise<void> {
    await this.db
      .prepare(`DELETE FROM auth_sessions WHERE token_hash = ?`)
      .bind(tokenHash)
      .run();
  }

  /** Cierra todas las sesiones del usuario (opcionalmente conservando una). */
  async deleteAuthSessionsForUser(userId: string, exceptTokenHash?: string): Promise<void> {
    if (exceptTokenHash) {
      await this.db
        .prepare(`DELETE FROM auth_sessions WHERE user_id = ? AND token_hash != ?`)
        .bind(userId, exceptTokenHash)
        .run();
    } else {
      await this.db
        .prepare(`DELETE FROM auth_sessions WHERE user_id = ?`)
        .bind(userId)
        .run();
    }
  }

  async purgeExpiredAuthSessions(nowSec: number): Promise<void> {
    await this.db
      .prepare(`DELETE FROM auth_sessions WHERE expires_at < ?`)
      .bind(nowSec)
      .run();
  }

  /** Las entrevistas hechas antes de iniciar sesión en este navegador pasan a la cuenta. */
  async adoptAnonymousSessions(userId: string, ownerId: string): Promise<void> {
    await this.db
      .prepare(
        `UPDATE interview_sessions SET user_id = ? WHERE owner_id = ? AND user_id IS NULL`
      )
      .bind(userId, ownerId)
      .run();
  }
}
