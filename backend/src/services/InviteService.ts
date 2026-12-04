import {
  InviteRepository,
  type InviteRow,
  type InviteConfig,
  INVITE_TTL_MINUTES,
} from "../repositories/InviteRepository";
import { generateUuid } from "../utils/uuid";
import { NotFoundError, UnauthorizedError, ValidationError } from "../utils/errors";
import type { UserRow, RoleTrack, Difficulty } from "../types/domain";

function generateInviteToken(): string {
  return generateUuid().replace(/-/g, "").slice(0, 12);
}

export interface InviteInfo {
  token: string;
  path: string;
  is_active: boolean;
  created_at: string;
  /** Caducidad del enlace (ISO-like SQLite datetime). null = legado sin caducidad. */
  expires_at: string | null;
  /** true si ya pasó expires_at. */
  is_expired: boolean;
  /** Minutos de TTL (informativo para el frontend). */
  ttl_minutes: number;
  config: {
    role_track: RoleTrack;
    difficulty: Difficulty;
    total_questions: 3 | 5 | 7;
    time_limit_seconds: 180 | 300 | null;
  } | null;
}

function rowToConfig(row: InviteRow): InviteInfo["config"] {
  if (
    !row.role_track ||
    !row.difficulty ||
    row.total_questions === null ||
    row.total_questions === undefined
  ) {
    return null;
  }
  return {
    role_track: row.role_track as RoleTrack,
    difficulty: row.difficulty as Difficulty,
    total_questions: row.total_questions as 3 | 5 | 7,
    time_limit_seconds: (row.time_limit_seconds as 180 | 300 | null) ?? null,
  };
}

/** Compara expires_at (formato SQLite datetime UTC) con ahora. */
function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  // SQLite datetime('now') es UTC "YYYY-MM-DD HH:MM:SS"
  const expMs = Date.parse(expiresAt.replace(" ", "T") + "Z");
  if (Number.isNaN(expMs)) return false;
  return Date.now() > expMs;
}

export class InviteService {
  private readonly repo: InviteRepository;

  constructor(db: D1Database) {
    this.repo = new InviteRepository(db);
  }

  private toInfo(row: InviteRow): InviteInfo {
    return {
      token: row.token,
      path: `/?invite=${row.token}`,
      is_active: row.is_active === 1,
      created_at: row.created_at,
      expires_at: row.expires_at ?? null,
      is_expired: isExpired(row.expires_at ?? null),
      ttl_minutes: INVITE_TTL_MINUTES,
      config: rowToConfig(row),
    };
  }

  async getOrCreate(user: UserRow): Promise<InviteInfo> {
    if (user.role !== "interviewer") {
      throw new UnauthorizedError("Only interviewers can have invite links");
    }

    let row = await this.repo.findByUserId(user.id);
    if (!row) {
      for (let i = 0; i < 3; i++) {
        try {
          row = await this.repo.create(generateInviteToken(), user.id);
          break;
        } catch (err) {
          if (i === 2) throw err;
        }
      }
    }

    if (!row) throw new Error("Failed to obtain invite");
    return this.toInfo(row);
  }

  async regenerate(user: UserRow): Promise<InviteInfo> {
    if (user.role !== "interviewer") {
      throw new UnauthorizedError("Only interviewers can regenerate invite links");
    }

    const existing = await this.repo.findByUserId(user.id);
    if (!existing) {
      return this.getOrCreate(user);
    }

    const row = await this.repo.regenerate(user.id, generateInviteToken());
    return this.toInfo(row);
  }

  async saveConfig(user: UserRow, config: InviteConfig): Promise<InviteInfo> {
    if (user.role !== "interviewer") {
      throw new UnauthorizedError("Only interviewers can configure invite links");
    }

    await this.getOrCreate(user);
    const row = await this.repo.updateConfig(user.id, config);
    return this.toInfo(row);
  }

  /**
   * Valida el token para el candidato.
   * Rechaza si no existe, está inactivo o ha caducado.
   */
  async resolveToken(token: string): Promise<{
    interviewerId: string;
    config: InviteInfo["config"];
    expires_at: string | null;
  }> {
    if (!token || token.length < 8 || token.length > 32) {
      throw new ValidationError("Invalid invite token");
    }

    const row = await this.repo.findByToken(token.trim().toLowerCase());
    if (!row) {
      throw new NotFoundError("Invite");
    }

    if (isExpired(row.expires_at ?? null)) {
      throw new ValidationError("Invite link has expired");
    }

    return {
      interviewerId: row.user_id,
      config: rowToConfig(row),
      expires_at: row.expires_at ?? null,
    };
  }
}
