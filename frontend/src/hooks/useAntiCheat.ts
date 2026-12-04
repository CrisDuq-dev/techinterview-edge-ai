import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "../lib/api";
import type { InterviewSession } from "../types/api";

/**
 * Detecta cambio de pestaña / pérdida de foco durante la fase de respuesta.
 *
 * - Primera infracción → modal de advertencia (warnings = 1).
 * - Segunda infracción → sesión bloqueada en el servidor (warnings >= 2).
 *
 * El contador vive en el backend: recargar la página no lo reinicia.
 * Hay un margen de ~1.5s para no castigar un cambio accidental muy corto.
 */
export function useAntiCheat(opts: {
  sessionId: string;
  /** Solo vigilar mientras el candidato está escribiendo la respuesta. */
  enabled: boolean;
  onBlocked: (session: InterviewSession) => void;
}) {
  const { sessionId, enabled, onBlocked } = opts;

  const [showWarning, setShowWarning] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const [reporting, setReporting] = useState(false);

  const leftAtRef = useRef<number | null>(null);
  const reportingRef = useRef(false);
  // Evita dobles disparos mientras el modal de warning está abierto.
  const lockedRef = useRef(false);

  const report = useCallback(async () => {
    if (reportingRef.current || lockedRef.current) return;
    reportingRef.current = true;
    setReporting(true);
    try {
      const result = await api.reportCheat(sessionId);
      if (result.blocked) {
        lockedRef.current = true;
        setShowWarning(false);
        setShowBlocked(true);
        onBlocked(result.session);
      } else {
        lockedRef.current = true;
        setShowWarning(true);
      }
    } catch {
      // Si falla la red, no bloqueamos localmente: el próximo evento lo reintentará.
    } finally {
      reportingRef.current = false;
      setReporting(false);
    }
  }, [sessionId, onBlocked]);

  const dismissWarning = useCallback(() => {
    setShowWarning(false);
    // Pequeño cooldown para no recontar el mismo cambio de pestaña.
    setTimeout(() => {
      lockedRef.current = false;
    }, 800);
  }, []);

  useEffect(() => {
    if (!enabled) {
      leftAtRef.current = null;
      return;
    }

    const GRACE_MS = 1500;

    const onVisibility = () => {
      if (document.hidden) {
        leftAtRef.current = Date.now();
      } else {
        const leftAt = leftAtRef.current;
        leftAtRef.current = null;
        if (leftAt && Date.now() - leftAt >= GRACE_MS) {
          void report();
        }
      }
    };

    const onBlur = () => {
      // blur puede dispararse al abrir devtools; usamos el mismo margen.
      if (leftAtRef.current === null) {
        leftAtRef.current = Date.now();
      }
    };

    const onFocus = () => {
      const leftAt = leftAtRef.current;
      leftAtRef.current = null;
      if (leftAt && Date.now() - leftAt >= GRACE_MS) {
        void report();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, report]);

  // Si la sesión ya venía bloqueada (p. ej. recarga).
  useEffect(() => {
    // no-op placeholder; el caller puede pasar enabled=false si status=blocked
  }, []);

  return {
    showWarning,
    showBlocked,
    reporting,
    dismissWarning,
  };
}
