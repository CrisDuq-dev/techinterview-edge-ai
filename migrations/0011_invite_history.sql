-- Guarda los enlaces de invitación retirados (al regenerar el enlace, el token anterior deja de
-- servir para empezar una prueba). Se conserva un tiempo para que un participante con el enlace
-- viejo pueda contactar al entrevistador desde el chat de TECHI y pedirle uno nuevo.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS invite_token_history (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  retired_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invite_token_history_user ON invite_token_history(user_id);
