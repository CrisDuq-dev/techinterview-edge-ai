/**
 * Registro de la aceptación de Términos y Condiciones / autorización de datos.
 * Se guarda en este navegador con la versión de los términos, la fecha y el idioma.
 * Si subes CONSENT_VERSION (porque cambiaste los términos), a todos se les vuelve a pedir.
 */
export const CONSENT_VERSION = "2026-12-v1";
const KEY = "tie_consent";

export interface ConsentRecord {
  version: string;
  acceptedAt: string;
  lang: string;
}

export function readConsent(): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConsentRecord;
    return parsed && typeof parsed.version === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function hasValidConsent(): boolean {
  return readConsent()?.version === CONSENT_VERSION;
}

export function recordConsent(lang: string): void {
  try {
    const record: ConsentRecord = {
      version: CONSENT_VERSION,
      acceptedAt: new Date().toISOString(),
      lang,
    };
    localStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    /* sin storage: se volverá a preguntar en la próxima visita */
  }
}
