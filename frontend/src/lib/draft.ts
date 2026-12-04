/** Borrador de la respuesta: sobrevive a recargas de la página (se guarda por pregunta). */
const prefix = "techinterview-draft-";

export function loadDraft(turnId: string): string {
  try {
    return localStorage.getItem(prefix + turnId) ?? "";
  } catch {
    return "";
  }
}

export function saveDraft(turnId: string, text: string): void {
  try {
    if (text) localStorage.setItem(prefix + turnId, text);
    else localStorage.removeItem(prefix + turnId);
  } catch {
    /* localStorage no disponible o lleno: el borrador es opcional */
  }
}

export function clearDraft(turnId: string): void {
  saveDraft(turnId, "");
}
