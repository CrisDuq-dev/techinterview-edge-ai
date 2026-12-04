import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { translations, type Language, type TranslationKey } from "./translations";
import { ApiError } from "../lib/api";
import type { Difficulty, RoleTrack } from "../types/api";

type Params = Record<string, string | number>;

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, params?: Params) => string;
  /** Nombre visible del stack (el valor interno guardado en BD no cambia). */
  trackLabel: (track: RoleTrack) => string;
  /** Nombre visible de la dificultad. */
  difficultyLabel: (difficulty: Difficulty) => string;
  /** Fecha/hora según el idioma elegido. Acepta el formato de SQLite ("YYYY-MM-DD HH:MM:SS", UTC). */
  formatDate: (sqliteUtc: string) => string;
  /** Convierte cualquier error en un mensaje traducido para mostrar al usuario. */
  errorMessage: (err: unknown) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = "techinterview-lang";

const TRACK_KEYS: Record<RoleTrack, TranslationKey> = {
  "Backend Node.js": "trackBackend",
  "SQL & Bases de Datos": "trackSql",
  "Frontend React": "trackFrontend",
  "Arquitectura Cloud & Edge": "trackCloud",
  "Python & Data Engineering": "trackPython",
  "QA & Pruebas de Software": "trackQa",
};

const DIFFICULTY_KEYS: Record<Difficulty, TranslationKey> = {
  Junior: "junior",
  Mid: "mid",
  Senior: "senior",
};

const ERROR_KEYS: Record<string, TranslationKey> = {
  NETWORK_ERROR: "errorNetwork",
  VALIDATION_ERROR: "errorValidation",
  NOT_FOUND: "errorNotFound",
  CONFLICT: "errorConflict",
  INTERNAL_ERROR: "errorAi",
  RATE_LIMITED: "errorRateLimited",
  USERNAME_TAKEN: "errorUsernameTaken",
  INVALID_CREDENTIALS: "errorInvalidCredentials",
  INVALID_RECOVERY: "errorInvalidRecovery",
  UNAUTHORIZED: "errorUnauthorized",
  OWNER_REQUIRED: "errorOwner",
};

function detectInitialLang(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch {
    /* localStorage no disponible */
  }
  return navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(detectInitialLang);

  const t = useCallback(
    (key: TranslationKey, params?: Params) => {
      let text: string = translations[lang][key] ?? translations.es[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          text = text.split(`{${k}}`).join(String(v));
        }
      }
      return text;
    },
    [lang]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignorar */
    }
    document.documentElement.lang = lang;
    document.title = translations[lang].appTitle;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", translations[lang].appDescription);
  }, [lang]);

  const setLang = useCallback((next: Language) => setLangState(next), []);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t,
      trackLabel: (track) => {
        const key = TRACK_KEYS[track];
        return key ? t(key) : track;
      },
      difficultyLabel: (difficulty) => {
        const key = DIFFICULTY_KEYS[difficulty];
        return key ? t(key) : difficulty;
      },
      formatDate: (sqliteUtc) => {
        const d = new Date(sqliteUtc.replace(" ", "T") + "Z");
        return Number.isNaN(d.getTime()) ? sqliteUtc : d.toLocaleString(lang);
      },
      errorMessage: (err) => {
        if (err instanceof ApiError) {
          return t(ERROR_KEYS[err.code] ?? "errorGeneric");
        }
        return t("errorGeneric");
      },
    }),
    [lang, setLang, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
