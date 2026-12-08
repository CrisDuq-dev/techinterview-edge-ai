-- TECHI: chat en tiempo (casi) real entre el participante (enlace de invitación) y el entrevistador.
-- El participante se identifica con el X-Owner-Id de su navegador; el entrevistador con su sesión.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS chat_threads (
  id                   TEXT PRIMARY KEY,
  interviewer_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  participant_owner_id TEXT NOT NULL,
  participant_name     TEXT NOT NULL,
  status               TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'active', 'declined', 'expired', 'closed')),
  -- Último mensaje del participante que el entrevistador ya vio (para el contador de no leídos).
  interviewer_read_id  INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chat_threads_interviewer
  ON chat_threads(interviewer_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_threads_participant
  ON chat_threads(participant_owner_id, interviewer_id, status);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id  TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  sender     TEXT NOT NULL CHECK (sender IN ('participant', 'interviewer')),
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(thread_id, id);

-- Presencia: el entrevistador "late" cada pocos segundos mientras tiene la app abierta.
CREATE TABLE IF NOT EXISTS chat_presence (
  user_id   TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_seen TEXT NOT NULL DEFAULT (datetime('now'))
);
