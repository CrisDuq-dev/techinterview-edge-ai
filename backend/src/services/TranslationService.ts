import type { Env } from "../types/env";
import type { Language } from "../types/domain";
import { AIService } from "../ai/AIService";
import { TranslationRepository } from "../repositories/TranslationRepository";

// Cada llamada a la IA recibe un lote pequeño para no truncar el JSON de salida.
const CHUNK_CHAR_BUDGET = 3000;
const CHUNK_MAX_ITEMS = 8;
const CONCURRENCY = 4;

interface Pending {
  text: string;
  key: string;
}

async function cacheKey(scope: string, target: Language, text: string): Promise<string> {
  const data = new TextEncoder().encode(`${scope}\n${target}\n${text}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function chunkByBudget(items: Pending[]): Pending[][] {
  const chunks: Pending[][] = [];
  let current: Pending[] = [];
  let size = 0;

  for (const item of items) {
    const overBudget = size + item.text.length > CHUNK_CHAR_BUDGET;
    if (current.length > 0 && (overBudget || current.length >= CHUNK_MAX_ITEMS)) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += item.text.length;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * Traduce contenido generado por la IA (preguntas, feedback, resumen) entre ES y EN.
 * Primero busca en la caché de D1; solo llama a la IA por lo que falta.
 */
export class TranslationService {
  private readonly repo: TranslationRepository;
  private readonly ai: AIService;

  constructor(env: Env) {
    this.repo = new TranslationRepository(env.DB);
    this.ai = new AIService(env.AI);
  }

  /** Devuelve las traducciones en el mismo orden que `texts`. */
  async translate(texts: string[], target: Language, scope: string): Promise<string[]> {
    const unique = [...new Set(texts.filter((t) => t.trim() !== ""))];
    const keyed: Pending[] = await Promise.all(
      unique.map(async (text) => ({ text, key: await cacheKey(scope, target, text) }))
    );

    const translated = new Map<string, string>();
    const cached = await this.repo.getMany(keyed.map((k) => k.key));
    const missing: Pending[] = [];

    for (const item of keyed) {
      const hit = cached.get(item.key);
      if (hit !== undefined) translated.set(item.text, hit);
      else missing.push(item);
    }

    const chunks = chunkByBudget(missing);
    for (let i = 0; i < chunks.length; i += CONCURRENCY) {
      await Promise.all(
        chunks.slice(i, i + CONCURRENCY).map(async (chunk) => {
          const output = await this.ai.translateBatch(
            chunk.map((c) => c.text),
            target
          );
          chunk.forEach((c, idx) => translated.set(c.text, output[idx]));

          // Un fallo al guardar la caché no debe tumbar la traducción.
          try {
            await this.repo.saveMany(
              target,
              chunk.map((c, idx) => ({ key: c.key, text: output[idx] }))
            );
          } catch (err) {
            console.warn("[TranslationService] cache write failed:", err);
          }
        })
      );
    }

    return texts.map((t) => (t.trim() === "" ? t : translated.get(t) ?? t));
  }
}
