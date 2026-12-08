import { api } from "./api";

/** Claves de sessionStorage del chat TECHI (viven solo mientras la pestaña esté abierta). */
export const THREAD_KEY = "tie_techi_thread";
export const NAME_KEY = "tie_techi_name";
export const HINT_KEY = "tie_techi_hint_seen";

/**
 * Termina la sesión de chat del participante: borra la conversación del servidor
 * y olvida el hilo y el nombre guardados en el navegador.
 */
export function endTechiSession(): void {
  let id: string | null = null;
  try {
    id = sessionStorage.getItem(THREAD_KEY);
    sessionStorage.removeItem(THREAD_KEY);
    sessionStorage.removeItem(NAME_KEY);
  } catch {
    /* ignore */
  }
  if (id) void api.chatDelete(id).catch(() => undefined);
}
