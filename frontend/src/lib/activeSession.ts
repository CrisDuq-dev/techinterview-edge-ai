/** Recuerda qué entrevista está en curso para recuperarla automáticamente al recargar. */
const KEY = "techinterview-active-session";

export function readActiveSession(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberActiveSession(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* sin localStorage no hay recuperación automática, pero "Reanudar" sigue funcionando */
  }
}

export function forgetActiveSession(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada que hacer */
  }
}
