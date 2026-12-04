-- Fase 4: anti-cheat
-- Añade cheat_warnings y permite status = 'blocked'.
-- SQLite no permite alterar un CHECK: recreamos la tabla de sesiones.

PRAGMA foreign_keys = OFF;

CREATE TABLE interview_sessions_new (
  id TEXT PRIMARY KEY,
  candidate_name TEXT NOT NULL,
  role_track TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Junior', 'Mid', 'Senior')),
  time_limit_seconds INTEGER DEFAULT NULL,
  total_questions INTEGER NOT NULL DEFAULT 5,
  current_question_index INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'blocked')),
  overall_score REAL DEFAULT NULL,
  executive_summary TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  summary_lang TEXT DEFAULT NULL,
  owner_id TEXT DEFAULT NULL,
  user_id TEXT DEFAULT NULL,
  via_invite INTEGER NOT NULL DEFAULT 0 CHECK (via_invite IN (0, 1)),
  cheat_warnings INTEGER NOT NULL DEFAULT 0
);

INSERT INTO interview_sessions_new (
  id, candidate_name, role_track, difficulty, time_limit_seconds,
  total_questions, current_question_index, status, overall_score,
  executive_summary, created_at, summary_lang, owner_id, user_id,
  via_invite, cheat_warnings
)
SELECT
  id, candidate_name, role_track, difficulty, time_limit_seconds,
  total_questions, current_question_index, status, overall_score,
  executive_summary, created_at, summary_lang, owner_id, user_id,
  COALESCE(via_invite, 0), 0
FROM interview_sessions;

DROP TABLE interview_sessions;
ALTER TABLE interview_sessions_new RENAME TO interview_sessions;

CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON interview_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_owner ON interview_sessions(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON interview_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_participants
  ON interview_sessions(user_id, via_invite, created_at DESC);

PRAGMA foreign_keys = ON;
