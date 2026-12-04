/** Reglas de nombres de persona (candidato / display name). */

export const NAME_MAX_LENGTH = 40;

/** Solo letras Unicode y espacios; recorta a NAME_MAX_LENGTH. */
export function filterPersonNameInput(raw: string): string {
  return raw.replace(/[^\p{L}\s]/gu, "").slice(0, NAME_MAX_LENGTH);
}

/** Nombre válido: 2–40 chars, solo letras y espacios internos. */
export function isValidPersonName(name: string): boolean {
  const t = name.trim().replace(/\s+/g, " ");
  if (t.length < 2 || t.length > NAME_MAX_LENGTH) return false;
  return /^[\p{L}]+(?:\s+[\p{L}]+)*$/u.test(t);
}

/** Solo letras y espacios (para el buscador de participantes). */
export function filterLettersOnlyInput(raw: string): string {
  return raw.replace(/[^\p{L}\s]/gu, "").slice(0, NAME_MAX_LENGTH);
}
