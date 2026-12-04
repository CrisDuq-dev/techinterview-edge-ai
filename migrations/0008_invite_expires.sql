-- Caducidad del enlace de invitación (30 minutos desde creación/regeneración/guardado de config).

PRAGMA foreign_keys = ON;

ALTER TABLE invites ADD COLUMN expires_at TEXT DEFAULT NULL;

-- Enlaces ya existentes: darles 30 minutos desde ahora para no romperlos de golpe.
UPDATE invites
   SET expires_at = datetime('now', '+30 minutes')
 WHERE expires_at IS NULL AND is_active = 1;
