-- Cuentas de usuario: entrevistadores (con empresa) y personas que practican (sin empresa).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,            -- siempre en minúsculas
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('interviewer', 'practice')),
  company TEXT,                             -- obligatoria para entrevistadores, NULL = "Sin empresa"
  password_hash TEXT NOT NULL,              -- PBKDF2-SHA256 (base64), nunca la contraseña
  password_salt TEXT NOT NULL,
  password_iterations INTEGER NOT NULL,
  recovery_hash TEXT NOT NULL,              -- SHA-256 del código de recuperación (nunca el código)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (role = 'practice' OR (company IS NOT NULL AND length(trim(company)) > 0))
);

-- Sesiones de inicio de sesión. Se guarda el hash del token; el token real solo vive en la cookie.
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at INTEGER NOT NULL               -- segundos desde epoch
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

-- Una entrevista puede pertenecer además a una cuenta (para verla desde otros dispositivos).
ALTER TABLE interview_sessions ADD COLUMN user_id TEXT DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_user ON interview_sessions(user_id, created_at DESC);
