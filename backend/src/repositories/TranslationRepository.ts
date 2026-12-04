/**
 * Caché de traducciones en D1. La clave es un hash del idioma destino + texto original,
 * así que no depende de la sesión: la misma frase solo se traduce una vez.
 */
export class TranslationRepository {
  constructor(private readonly db: D1Database) {}

  /** D1 limita los parámetros por consulta, por eso se consulta en bloques. */
  async getMany(keys: string[]): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    const BLOCK = 50;

    for (let i = 0; i < keys.length; i += BLOCK) {
      const slice = keys.slice(i, i + BLOCK);
      const placeholders = slice.map(() => "?").join(",");
      const { results } = await this.db
        .prepare(
          `SELECT cache_key, translated_text FROM translation_cache WHERE cache_key IN (${placeholders})`
        )
        .bind(...slice)
        .all<{ cache_key: string; translated_text: string }>();

      for (const row of results ?? []) {
        found.set(row.cache_key, row.translated_text);
      }
    }
    return found;
  }

  async saveMany(
    targetLang: string,
    rows: Array<{ key: string; text: string }>
  ): Promise<void> {
    if (rows.length === 0) return;
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO translation_cache (cache_key, target_lang, translated_text)
       VALUES (?, ?, ?)`
    );
    await this.db.batch(rows.map((r) => stmt.bind(r.key, targetLang, r.text)));
  }
}
