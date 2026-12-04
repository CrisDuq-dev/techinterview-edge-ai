-- Reanudar: hora (del servidor) en que se mostró cada pregunta por primera vez.
ALTER TABLE interview_turns ADD COLUMN started_at TEXT DEFAULT NULL;

-- Seguridad: cada entrevista pertenece a un navegador (owner_id). NULL = datos anteriores a esta migración.
ALTER TABLE interview_sessions ADD COLUMN owner_id TEXT DEFAULT NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_owner ON interview_sessions(owner_id, created_at DESC);

-- Seguridad: contadores del limitador de peticiones (se limpian solos al expirar).
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_expires ON rate_limits(expires_at);
