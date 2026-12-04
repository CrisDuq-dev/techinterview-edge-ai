import type { AuthUser, UserRow, UserRole } from "../types/domain";
import { UserRepository } from "../repositories/UserRepository";
import {
  DUMMY_PASSWORD_RECORD,
  constantTimeEqual,
  generateRecoveryCode,
  hashPassword,
  hashRecoveryCode,
  randomToken,
  sha256Hex,
  verifyPassword,
} from "../utils/crypto";
import {
  InvalidCredentialsError,
  InvalidRecoveryError,
  UsernameTakenError,
} from "../utils/errors";
import { generateUuid } from "../utils/uuid";

/** Duración de la sesión iniciada (se guarda también en la cookie). */
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

export function toAuthUser(user: UserRow): AuthUser {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    role: user.role,
    company: user.company,
    created_at: user.created_at,
  };
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message);
}

export interface AuthResult {
  user: AuthUser;
  /** Token para la cookie (el servidor solo guarda su hash). */
  token: string;
}

export class AuthService {
  private readonly users: UserRepository;

  constructor(db: D1Database) {
    this.users = new UserRepository(db);
  }

  private async openSession(userId: string): Promise<string> {
    const token = randomToken();
    await this.users.createAuthSession(
      await sha256Hex(token),
      userId,
      nowSeconds() + SESSION_TTL_SECONDS
    );
    return token;
  }

  async register(input: {
    account_type: UserRole;
    display_name: string;
    company: string | null;
    username: string;
    password: string;
    ownerId: string | null;
  }): Promise<AuthResult & { recovery_code: string }> {
    if (await this.users.findByUsername(input.username)) {
      throw new UsernameTakenError();
    }

    const password = await hashPassword(input.password);
    const recoveryCode = generateRecoveryCode();

    let user: UserRow;
    try {
      user = await this.users.create({
        id: generateUuid(),
        username: input.username,
        display_name: input.display_name,
        role: input.account_type,
        company: input.account_type === "interviewer" ? input.company : null,
        password_hash: password.hash,
        password_salt: password.salt,
        password_iterations: password.iterations,
        recovery_hash: await hashRecoveryCode(recoveryCode),
      });
    } catch (err) {
      // Dos registros simultáneos con el mismo usuario: gana el primero.
      if (isUniqueViolation(err)) throw new UsernameTakenError();
      throw err;
    }

    if (input.ownerId) await this.users.adoptAnonymousSessions(user.id, input.ownerId);

    return {
      user: toAuthUser(user),
      token: await this.openSession(user.id),
      recovery_code: recoveryCode,
    };
  }

  async login(input: {
    username: string;
    password: string;
    ownerId: string | null;
  }): Promise<AuthResult> {
    const user = await this.users.findByUsername(input.username);

    if (!user) {
      // Se gasta el mismo tiempo que con un usuario real para no revelar si existe.
      await verifyPassword(input.password, DUMMY_PASSWORD_RECORD);
      throw new InvalidCredentialsError();
    }

    const ok = await verifyPassword(input.password, {
      hash: user.password_hash,
      salt: user.password_salt,
      iterations: user.password_iterations,
    });
    if (!ok) throw new InvalidCredentialsError();

    if (input.ownerId) await this.users.adoptAnonymousSessions(user.id, input.ownerId);

    return { user: toAuthUser(user), token: await this.openSession(user.id) };
  }

  async logout(token: string): Promise<void> {
    await this.users.deleteAuthSession(await sha256Hex(token));
  }

  /** Usuario de un token de cookie (null si no hay, no existe o venció). */
  async userForToken(
    token: string
  ): Promise<{ user: UserRow; tokenHash: string } | null> {
    const tokenHash = await sha256Hex(token);
    const user = await this.users.findUserByTokenHash(tokenHash, nowSeconds());
    if (!user) return null;

    if (Math.random() < 0.01) {
      await this.users.purgeExpiredAuthSessions(nowSeconds());
    }
    return { user, tokenHash };
  }

  /** Olvidé mi contraseña: usuario + código de recuperación → contraseña nueva y código nuevo. */
  async recover(input: {
    username: string;
    recovery_code: string;
    new_password: string;
    ownerId: string | null;
  }): Promise<AuthResult & { recovery_code: string }> {
    const user = await this.users.findByUsername(input.username);
    const provided = await hashRecoveryCode(input.recovery_code);

    // Si el usuario no existe se compara contra un valor falso para no filtrar su existencia.
    const stored = user?.recovery_hash ?? (await sha256Hex("no-such-user"));
    const enc = new TextEncoder();
    const match = constantTimeEqual(enc.encode(provided), enc.encode(stored));

    if (!user || !match) throw new InvalidRecoveryError();

    const password = await hashPassword(input.new_password);
    const newCode = generateRecoveryCode();

    await this.users.updatePassword(user.id, {
      hash: password.hash,
      salt: password.salt,
      iterations: password.iterations,
    });
    await this.users.updateRecoveryHash(user.id, await hashRecoveryCode(newCode));
    // Quien tenía la contraseña vieja (o se la robaron) queda fuera.
    await this.users.deleteAuthSessionsForUser(user.id);

    if (input.ownerId) await this.users.adoptAnonymousSessions(user.id, input.ownerId);

    return {
      user: toAuthUser(user),
      token: await this.openSession(user.id),
      recovery_code: newCode,
    };
  }

  async changePassword(input: {
    user: UserRow;
    currentTokenHash: string;
    current_password: string;
    new_password: string;
  }): Promise<void> {
    const ok = await verifyPassword(input.current_password, {
      hash: input.user.password_hash,
      salt: input.user.password_salt,
      iterations: input.user.password_iterations,
    });
    if (!ok) throw new InvalidCredentialsError();

    const password = await hashPassword(input.new_password);
    await this.users.updatePassword(input.user.id, {
      hash: password.hash,
      salt: password.salt,
      iterations: password.iterations,
    });
    // Se cierran las demás sesiones; esta se conserva.
    await this.users.deleteAuthSessionsForUser(input.user.id, input.currentTokenHash);
  }

  /** Genera un código de recuperación nuevo (el anterior deja de servir). Pide la contraseña. */
  async regenerateRecoveryCode(input: {
    user: UserRow;
    password: string;
  }): Promise<string> {
    const ok = await verifyPassword(input.password, {
      hash: input.user.password_hash,
      salt: input.user.password_salt,
      iterations: input.user.password_iterations,
    });
    if (!ok) throw new InvalidCredentialsError();

    const code = generateRecoveryCode();
    await this.users.updateRecoveryHash(input.user.id, await hashRecoveryCode(code));
    return code;
  }
}
