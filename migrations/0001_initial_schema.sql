PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS interview_sessions (
  id TEXT PRIMARY KEY,
  candidate_name TEXT NOT NULL,
  role_track TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Junior', 'Mid', 'Senior')),
  time_limit_seconds INTEGER DEFAULT NULL,
  total_questions INTEGER NOT NULL DEFAULT 5,
  current_question_index INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  overall_score REAL DEFAULT NULL,
  executive_summary TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_turns (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
  turn_number INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  question_topic TEXT NOT NULL,
  expected_concepts_json TEXT NOT NULL,
  candidate_answer TEXT DEFAULT NULL,
  time_taken_seconds INTEGER DEFAULT NULL,
  score_technical_accuracy INTEGER CHECK (score_technical_accuracy BETWEEN 0 AND 10),
  score_depth_clarity INTEGER CHECK (score_depth_clarity BETWEEN 0 AND 10),
  score_edge_cases INTEGER CHECK (score_edge_cases BETWEEN 0 AND 10),
  turn_average_score REAL DEFAULT NULL,
  feedback_strengths TEXT DEFAULT NULL,
  feedback_gaps TEXT DEFAULT NULL,
  ideal_reference_answer TEXT DEFAULT NULL,
  answered_at TEXT DEFAULT NULL,
  UNIQUE (session_id, turn_number)
);

CREATE INDEX IF NOT EXISTS idx_turns_session_id ON interview_turns(session_id);
CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON interview_sessions(created_at DESC);
