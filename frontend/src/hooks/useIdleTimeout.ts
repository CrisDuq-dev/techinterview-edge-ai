import { useCallback, useEffect, useRef, useState } from "react";

const IDLE_MS = 15 * 60 * 1000; // 15 minutos sin actividad
const GRACE_MS = 60 * 1000; // 60 s para elegir en el modal

/**
 * Cierra la sesión si el usuario autenticado no interactúa durante IDLE_MS.
 * Muestra un modal de gracia GRACE_MS; si no responde, hace logout automático.
 */
export function useIdleTimeout(opts: {
  enabled: boolean;
  onLogout: () => void | Promise<void>;
}) {
  const { enabled, onLogout } = opts;
  const [showPrompt, setShowPrompt] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.floor(GRACE_MS / 1000));

  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const graceTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;

  const clearTimers = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (graceTimer.current) clearInterval(graceTimer.current);
    idleTimer.current = null;
    graceTimer.current = null;
  }, []);

  const startGrace = useCallback(() => {
    setShowPrompt(true);
    setSecondsLeft(Math.floor(GRACE_MS / 1000));
    if (graceTimer.current) clearInterval(graceTimer.current);
    const started = Date.now();
    graceTimer.current = setInterval(() => {
      const left = Math.ceil((GRACE_MS - (Date.now() - started)) / 1000);
      if (left <= 0) {
        if (graceTimer.current) clearInterval(graceTimer.current);
        setShowPrompt(false);
        void onLogoutRef.current();
      } else {
        setSecondsLeft(left);
      }
    }, 250);
  }, []);

  const resetIdle = useCallback(() => {
    if (!enabled || showPrompt) return;
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(startGrace, IDLE_MS);
  }, [enabled, showPrompt, startGrace]);

  const staySignedIn = useCallback(() => {
    clearTimers();
    setShowPrompt(false);
    // reinicia el ciclo de idle
    idleTimer.current = setTimeout(startGrace, IDLE_MS);
  }, [clearTimers, startGrace]);

  const signOutNow = useCallback(() => {
    clearTimers();
    setShowPrompt(false);
    void onLogoutRef.current();
  }, [clearTimers]);

  useEffect(() => {
    if (!enabled) {
      clearTimers();
      setShowPrompt(false);
      return;
    }

    const events = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "click"] as const;
    const onActivity = () => resetIdle();

    for (const e of events) window.addEventListener(e, onActivity, { passive: true });
    resetIdle();

    return () => {
      for (const e of events) window.removeEventListener(e, onActivity);
      clearTimers();
    };
  }, [enabled, resetIdle, clearTimers]);

  return {
    showPrompt,
    secondsLeft,
    staySignedIn,
    signOutNow,
  };
}
