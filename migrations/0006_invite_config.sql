-- Configuración de la prueba asociada al enlace del entrevistador.
-- Si estos campos tienen valor, el candidato no puede cambiarlos.

PRAGMA foreign_keys = ON;

ALTER TABLE invites ADD COLUMN role_track TEXT DEFAULT NULL;
ALTER TABLE invites ADD COLUMN difficulty TEXT DEFAULT NULL;
ALTER TABLE invites ADD COLUMN total_questions INTEGER DEFAULT NULL;
ALTER TABLE invites ADD COLUMN time_limit_seconds INTEGER DEFAULT NULL;
