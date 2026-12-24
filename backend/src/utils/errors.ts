/**
 * Centralized HTTP error classes and response helpers.
 */

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super(
      "NOT_FOUND",
      id ? `${resource} with id '${id}' not found` : `${resource} not found`,
      404
    );
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super("VALIDATION_ERROR", message, 400);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super("CONFLICT", message, 409);
  }
}

/** Hace falta iniciar sesión. */
export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super("UNAUTHORIZED", message, 401);
  }
}

/** Usuario o contraseña incorrectos (mismo mensaje en ambos casos a propósito). */
export class InvalidCredentialsError extends AppError {
  constructor() {
    super("INVALID_CREDENTIALS", "Invalid username or password", 401);
  }
}

/** Usuario o código de recuperación incorrectos (mismo mensaje en ambos casos a propósito). */
export class InvalidRecoveryError extends AppError {
  constructor() {
    super("INVALID_RECOVERY", "Invalid username or recovery code", 401);
  }
}

export class UsernameTakenError extends AppError {
  constructor() {
    super("USERNAME_TAKEN", "That username is already taken", 409);
  }
}

/** El navegador no envió un identificador de propietario válido. */
export class OwnerRequiredError extends AppError {
  constructor() {
    super("OWNER_REQUIRED", "A valid X-Owner-Id header is required", 401);
  }
}

/** Demasiadas peticiones: el cliente debe esperar `retryAfterSeconds`. */
export class RateLimitError extends AppError {
  constructor(public readonly retryAfterSeconds: number) {
    super("RATE_LIMITED", "Too many requests, please try again later", 429);
  }
}

export class InternalError extends AppError {
  constructor(message = "An unexpected error occurred") {
    super("INTERNAL_ERROR", message, 500);
  }
}

export function toErrorResponse(err: unknown): {
  status: number;
  body: { success: false; error: { code: string; message: string } };
} {
  // Los detalles de un fallo interno se registran, pero no se envían al navegador.
  if (err instanceof AppError && err.status < 500) {
    return {
      status: err.status,
      body: {
        success: false,
        error: { code: err.code, message: err.message },
      },
    };
  }

  console.error("[UnhandledError]", err);
  return {
    status: 500,
    body: {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
      },
    },
  };
}
