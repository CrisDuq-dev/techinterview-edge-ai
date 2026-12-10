import { useCallback, useEffect, useRef, useState } from "react";

/** Minutos sin actividad antes de mostrar el aviso. */
export const IDLE_MS = 5 * 60 * 1000;
/** Tiempo que dura el conteo del aviso antes de cerrar la sesión. */
export const GRACE_MS = 3 * 60 * 1000;

const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "click"] as const;

/**
 * Cierra la sesión si el usuario autenticado no interactúa durante IDLE_MS.
 * Primero muestra un aviso con un conteo de GRACE_MS; si no responde, hace logout automático.
 *
 * Funciona con marcas de tiempo (no con un único setTimeout largo): así sigue siendo correcto
 * aunque el navegador congele la pestaña en segundo plano o el equipo se suspenda.
 */
export function useIdleTimeout(opts: {
  enabled: boolean;
  onLogout: () => void | Promise<void>;
}) {
  const { enabled, onLogout } = opts;
  const [showPrompt, setShowPrompt] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.floor(GRACE_MS / 1000));

  const lastActivity = useRef(Date.now());
  const graceStart = useRef<number | null>(null);
  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;

  const resetAll = useCallback(() => {
    lastActivity.current = Date.now();
    graceStart.current = null;
    setShowPrompt(false);
    setSecondsLeft(Math.floor(GRACE_MS / 1000));
  }, []);

  const staySignedIn = useCallback(() => {
    resetAll();
  }, [resetAll]);

  const signOutNow = useCallback(() => {
    resetAll();
    void onLogoutRef.current();
  }, [resetAll]);

  useEffect(() => {
    if (!enabled) {
      resetAll();
      return;
    }

    lastActivity.current = Date.now();
    graceStart.current = null;

    const check = () => {
      const now = Date.now();

      if (graceStart.current === null) {
        // Fase 1: esperando inactividad
        if (now - lastActivity.current >= IDLE_MS) {
          graceStart.current = now;
          setSecondsLeft(Math.floor(GRACE_MS / 1000));
          setShowPrompt(true);
        }
        return;
      }

      // Fase 2: aviso con conteo
      const left = Math.ceil((GRACE_MS - (now - graceStart.current)) / 1000);
      if (left <= 0) {
        resetAll();
        void onLogoutRef.current();
      } else {
        setSecondsLeft(left);
      }
    };

    // Mientras se muestra el aviso, la actividad NO lo cierra solo: hay que pulsar
    // "Seguir conectado" (así un movimiento accidental del mouse no esconde el aviso).
    let lastTick = 0;
    const onActivity = () => {
      if (graceStart.current !== null) return;
      const now = Date.now();
      if (now - lastTick < 1000) return; // mousemove dispara muchísimo: se limita a 1/s
      lastTick = now;
      lastActivity.current = now;
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    for (const e of ACTIVITY_EVENTS) window.addEventListener(e, onActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(check, 1000);

    return () => {
      for (const e of ACTIVITY_EVENTS) window.removeEventListener(e, onActivity);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [enabled, resetAll]);

  return { showPrompt, secondsLeft, staySignedIn, signOutNow };
}
