-- Sistema de enlaces de invitación para entrevistadores.
-- Cada entrevistador tiene un token permanente que puede regenerar.
-- Las sesiones creadas con ese token quedan asociadas al entrevistador (user_id).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS invites (
  token       TEXT PRIMARY KEY,                          -- token corto URL-safe (ej. aB3xY7kLmN2p)
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_invites_user ON invites(user_id);
CREATE INDEX IF NOT EXISTS idx_invites_active ON invites(is_active);

-- Marca si la sesión se originó desde un enlace de invitación.
-- Útil para filtrar participantes vs. sesiones de práctica del propio entrevistador.
ALTER TABLE interview_sessions ADD COLUMN via_invite INTEGER NOT NULL DEFAULT 0 CHECK (via_invite IN (0, 1));

-- Índice para listar rápido los participantes de un entrevistador.
CREATE INDEX IF NOT EXISTS idx_sessions_participants
  ON interview_sessions(user_id, via_invite, created_at DESC);
