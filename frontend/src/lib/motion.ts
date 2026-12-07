import { useSyncExternalStore } from "react";

/**
 * Preferencia "animaciones activadas / desactivadas".
 * - Se guarda en el navegador (localStorage) y se aplica con data-motion en <html>.
 * - Si la persona nunca eligió, se respeta la preferencia "reducir movimiento" de su sistema.
 */
const KEY = "tie_animations";
const listeners = new Set<() => void>();

function readInitial(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "on") return true;
    if (v === "off") return false;
  } catch {
    /* ignore */
  }
  try {
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return true;
  }
}

let enabled = readInitial();

function apply() {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.motion = enabled ? "on" : "off";
  }
}
apply(); // antes del primer pintado: nada se anima si están desactivadas

export function areAnimationsEnabled(): boolean {
  return enabled;
}

export function setAnimationsEnabled(value: boolean) {
  enabled = value;
  try {
    localStorage.setItem(KEY, value ? "on" : "off");
  } catch {
    /* ignore */
  }
  apply();
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** true = animaciones activadas. Se actualiza en vivo al cambiar la preferencia. */
export function useAnimationsEnabled(): boolean {
  return useSyncExternalStore(subscribe, () => enabled, () => true);
}
