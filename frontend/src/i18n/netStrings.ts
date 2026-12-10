import type { Language } from "./translations";

const STRINGS = {
  es: {
    aria: "Estado de la conexión",
    online: "En línea",
    slow: "Conexión lenta",
    offline: "Sin conexión",
    offlineHint: "Sin internet. Tu avance se guarda al reconectar.",
    toastOffline: "Se perdió la conexión a internet",
    toastOnline: "Conexión restablecida",
    toastSlow: "Tu conexión está lenta",
    toastAiDown: "La IA no responde por ahora",
    toastAiUp: "La IA volvió a responder",
    latency: "Latencia",
    download: "Bajada",
    upload: "Subida",
    ai: "IA",
    aiOk: "Disponible",
    aiDown: "Sin respuesta",
    aiUnknown: "Sin datos aún",
    measure: "Medir ahora",
    measuring: "Midiendo…",
    estimate: "Velocidades estimadas.",
    notMeasured: "—",
  },
  en: {
    aria: "Connection status",
    online: "Online",
    slow: "Slow connection",
    offline: "Offline",
    offlineHint: "No internet. Your progress is kept until you reconnect.",
    toastOffline: "Internet connection lost",
    toastOnline: "Connection restored",
    toastSlow: "Your connection is slow",
    toastAiDown: "The AI isn't responding right now",
    toastAiUp: "The AI is responding again",
    latency: "Latency",
    download: "Download",
    upload: "Upload",
    ai: "AI",
    aiOk: "Available",
    aiDown: "Not responding",
    aiUnknown: "No data yet",
    measure: "Measure now",
    measuring: "Measuring…",
    estimate: "Estimated speeds.",
    notMeasured: "—",
  },
} as const;

export type NetStringKey = keyof (typeof STRINGS)["es"];

export function netText(lang: Language, key: NetStringKey): string {
  return STRINGS[lang][key];
}
