import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

interface TimerProps {
  limitSeconds: number;
  /** Momento (ms desde epoch, reloj del navegador) en que empezó la pregunta. */
  startedAt: number;
  onExpire: () => void;
  active: boolean;
}

const remainingFor = (limitSeconds: number, startedAt: number) =>
  Math.max(0, limitSeconds - Math.floor((Date.now() - startedAt) / 1000));

/**
 * Cuenta regresiva basada en la hora de inicio (no en "restar 1 cada segundo"):
 * - Sigue correcta si la pestaña estuvo en segundo plano.
 * - No se reinicia si el componente se vuelve a montar (p. ej. tras un envío fallido).
 * - Al reanudar una entrevista, arranca con el tiempo que realmente queda.
 */
export function Timer({ limitSeconds, startedAt, onExpire, active }: TimerProps) {
  const [remaining, setRemaining] = useState(() => remainingFor(limitSeconds, startedAt));
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    expiredRef.current = false;
    setRemaining(remainingFor(limitSeconds, startedAt));
  }, [limitSeconds, startedAt]);

  useEffect(() => {
    if (!active) return;

    const tick = () => {
      const left = remainingFor(limitSeconds, startedAt);
      setRemaining(left);
      if (left <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpireRef.current();
      }
    };

    tick(); // comprobación inmediata: al reanudar, el tiempo pudo haberse agotado ya
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active, limitSeconds, startedAt]);

  const isWarning = remaining <= 20;
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const display = `${mins}:${secs.toString().padStart(2, "0")}`;

  return (
    <div
      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono text-sm font-semibold transition-colors ${
        isWarning
          ? "bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse"
          : "bg-zinc-800 text-zinc-300 border border-zinc-700"
      }`}
    >
      <Clock size={14} />
      {display}
    </div>
  );
}
