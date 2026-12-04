import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useI18n } from "./I18nContext";
import type { Language } from "./translations";

/** Un texto generado por la IA y el idioma en el que se generó (null = desconocido). */
export interface TranslatableItem {
  text: string | null | undefined;
  from: Language | null | undefined;
}

export type TranslationStatus = "idle" | "loading" | "error";

// Caché en memoria: al volver a un idioma ya traducido el cambio es instantáneo.
const cache = new Map<string, string>();
// Evita peticiones duplicadas idénticas (p. ej. StrictMode en desarrollo).
const inflight = new Map<string, Promise<void>>();

const keyOf = (target: Language, text: string) => `${target}\u0000${text}`;

function needsTranslation(item: TranslatableItem, target: Language): boolean {
  return (
    !!item.text &&
    item.text.trim() !== "" &&
    item.from !== target &&
    !cache.has(keyOf(target, item.text))
  );
}

async function fetchTranslations(texts: string[], target: Language): Promise<void> {
  const pending = [...new Set(texts)].filter((t) => !cache.has(keyOf(target, t)));
  if (pending.length === 0) return;

  const signature = `${target}\u0001${pending.join("\u0001")}`;
  const running = inflight.get(signature);
  if (running) return running;

  const job = api
    .translate({ target, texts: pending })
    .then(({ translations }) => {
      pending.forEach((text, i) => {
        cache.set(keyOf(target, text), translations[i] ?? text);
      });
    })
    .finally(() => inflight.delete(signature));

  inflight.set(signature, job);
  return job;
}

/**
 * Traduce el contenido dinámico generado por la IA al idioma activo de la interfaz.
 * - Solo pide traducción de lo que está en otro idioma.
 * - Mientras llega la traducción se muestra el texto original (nunca queda en blanco).
 */
export function useContentTranslator(items: TranslatableItem[]) {
  const { lang } = useI18n();
  const [version, setVersion] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [status, setStatus] = useState<TranslationStatus>("idle");

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const signature = items.map((i) => `${i.from ?? "?"}|${i.text ?? ""}`).join("\u0001");

  useEffect(() => {
    const texts = itemsRef.current
      .filter((i) => needsTranslation(i, lang))
      .map((i) => i.text as string);

    if (texts.length === 0) {
      setStatus("idle");
      return;
    }

    let cancelled = false;
    setStatus("loading");

    fetchTranslations(texts, lang)
      .then(() => {
        if (cancelled) return;
        setStatus("idle");
        setVersion((v) => v + 1);
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [lang, signature, retryCount]);

  /** Texto listo para mostrar en el idioma activo. */
  const tr = useCallback(
    (text: string | null | undefined, from: Language | null | undefined): string => {
      if (!text) return "";
      if (from === lang) return text;
      return cache.get(keyOf(lang, text)) ?? text;
    },
    // `version` cambia cuando llegan traducciones nuevas
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, version]
  );

  /** Garantiza que estos textos estén traducidos (p. ej. antes de exportar). */
  const ensure = useCallback(
    async (list: TranslatableItem[]): Promise<void> => {
      const texts = list.filter((i) => needsTranslation(i, lang)).map((i) => i.text as string);
      if (texts.length === 0) return;
      await fetchTranslations(texts, lang);
      setVersion((v) => v + 1);
    },
    [lang]
  );

  const retry = useCallback(() => setRetryCount((n) => n + 1), []);

  return { tr, ensure, status, retry };
}
