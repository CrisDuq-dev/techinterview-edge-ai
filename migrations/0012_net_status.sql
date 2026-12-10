-- Estado compartido de servicios externos (hoy: la IA). Una sola fila por servicio.
-- Así, aunque haya muchas personas conectadas, la IA se comprueba como máximo una vez cada pocos minutos.

CREATE TABLE IF NOT EXISTS net_status (
  key        TEXT PRIMARY KEY,
  ok         INTEGER NOT NULL,
  checked_at TEXT NOT NULL DEFAULT (datetime('now'))
);
