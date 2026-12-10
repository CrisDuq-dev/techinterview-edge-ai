/**
 * Marca "esta pestaña inició sesión".
 *
 * sessionStorage sobrevive a recargar (F5) pero se borra al cerrar la pestaña. Así, si alguien
 * cierra la pestaña sin pulsar "Cerrar sesión", al volver a entrar no encuentra la marca y el
 * sistema le pide usuario y contraseña de nuevo.
 *
 * Si hay varias pestañas abiertas a la vez, una pestaña nueva le pregunta a las demás (por
 * BroadcastChannel) si siguen vivas; si alguna responde, la sesión continúa sin pedir login.
 */
const KEY = "tie_tab_auth";
const CHANNEL = "tie_auth_channel";

export function markTabAuth(): void {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    /* sin sessionStorage no se puede marcar */
  }
}

export function clearTabAuth(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function hasTabAuth(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Esta pestaña contesta cuando otra pestaña nueva pregunta si hay una sesión viva. */
export function listenForTabPings(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e: MessageEvent) => {
    if (e.data === "ping" && hasTabAuth()) channel.postMessage("alive");
  };
  return () => channel.close();
}

/** ¿Hay otra pestaña abierta con la sesión iniciada? (responde en ~300 ms como máximo) */
export function anotherTabIsAlive(timeoutMs = 300): Promise<boolean> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const channel = new BroadcastChannel(CHANNEL);
    const done = (alive: boolean) => {
      window.clearTimeout(timer);
      channel.close();
      resolve(alive);
    };
    const timer = window.setTimeout(() => done(false), timeoutMs);
    channel.onmessage = (e: MessageEvent) => {
      if (e.data === "alive") done(true);
    };
    channel.postMessage("ping");
  });
}
