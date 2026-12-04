-- Idioma en el que se generó cada contenido de la IA (NULL = datos antiguos, idioma desconocido).
ALTER TABLE interview_turns ADD COLUMN question_lang TEXT DEFAULT NULL;
ALTER TABLE interview_turns ADD COLUMN feedback_lang TEXT DEFAULT NULL;
ALTER TABLE interview_sessions ADD COLUMN summary_lang TEXT DEFAULT NULL;

-- Caché de traducciones: la misma frase traducida al mismo idioma no vuelve a llamar a la IA.
CREATE TABLE IF NOT EXISTS translation_cache (
  cache_key TEXT PRIMARY KEY,
  target_lang TEXT NOT NULL,
  translated_text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
