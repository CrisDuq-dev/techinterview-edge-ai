import { useEffect, useRef } from "react";
import { Clock, ArrowLeft, ArrowRight } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";

interface Props {
  open: boolean;
  secondsLeft: number;
  /** Duración total del conteo (para el anillo de progreso). */
  totalSeconds: number;
  onStay: () => void;
  onSignOut: () => void;
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const RING_RADIUS = 52;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** Aviso de "tu sesión está por cerrarse" con conteo regresivo en un anillo. */
export function IdleWarningDialog({ open, secondsLeft, totalSeconds, onStay, onSignOut }: Props) {
  const { t, lang } = useI18n();
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) stayRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const clock = formatClock(secondsLeft);
  const ratio = Math.max(0, Math.min(1, secondsLeft / totalSeconds));
  const urgent = secondsLeft <= 50; // últimos 50 s: todo pasa a rojo

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-title"
        aria-describedby="idle-body"
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950 p-6 shadow-2xl shadow-cyan-950/30 sm:p-8"
      >
        {/* Franja de color superior */}
        <div
          className={`absolute inset-x-0 top-0 h-1 ${
            urgent
              ? "bg-gradient-to-r from-rose-600 via-rose-400 to-rose-600"
              : "bg-gradient-to-r from-cyan-600 via-cyan-300 to-cyan-600"
          }`}
        />
        {/* Resplandor de fondo */}
        <div
          className={`pointer-events-none absolute -left-10 top-1/2 h-56 w-56 -translate-y-1/2 rounded-full blur-3xl ${
            urgent ? "bg-rose-500/10" : "bg-cyan-500/10"
          }`}
        />

        <div className="relative flex flex-col items-center gap-6 sm:flex-row sm:gap-8">
          {/* Izquierda: anillo con el conteo */}
          <div className="flex shrink-0 flex-col items-center gap-2">
            <div className="relative h-36 w-36">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                <circle cx="60" cy="60" r={RING_RADIUS} fill="none" strokeWidth="7" className="stroke-zinc-800" />
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={RING_LENGTH}
                  strokeDashoffset={RING_LENGTH * (1 - ratio)}
                  className={`transition-[stroke-dashoffset] duration-1000 ease-linear ${
                    urgent ? "stroke-rose-500" : "stroke-cyan-400"
                  }`}
                />
              </svg>
              <div
                className={`absolute inset-0 flex items-center justify-center font-mono text-3xl font-bold tabular-nums ${
                  urgent ? "text-rose-400" : "text-cyan-400"
                }`}
                aria-live="polite"
              >
                {clock}
              </div>
            </div>
            <p
              className={`text-center text-xs font-medium uppercase tracking-widest transition-colors ${
                urgent ? "text-rose-400" : "text-cyan-400"
              }`}
            >
              {lang === "es" ? "Cierre automático" : "Automatic sign-out"}
            </p>
          </div>

          {/* Derecha: mensaje y botones */}
          <div className="flex min-w-0 flex-1 flex-col gap-5 text-center sm:text-left">
            <div className="space-y-2">
              <div className="flex items-center justify-center gap-3 sm:justify-start">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-20 ${
                      urgent ? "bg-rose-400" : "bg-cyan-400"
                    }`}
                  />
                  <span
                    className={`relative flex h-10 w-10 items-center justify-center rounded-full border ${
                      urgent
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-400"
                        : "border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
                    }`}
                  >
                    <Clock size={20} />
                  </span>
                </span>
                <h3 id="idle-title" className="text-lg font-semibold text-zinc-100">
                  {t("idleTitle")}
                </h3>
              </div>
              <p id="idle-body" className="text-sm leading-relaxed text-zinc-400">
                {t("idleBody", { time: clock })}
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              {/* Cerrar sesión → flecha a la izquierda */}
              <button
                type="button"
                onClick={onSignOut}
                className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-800/60 px-5 py-2.5 text-sm font-medium text-zinc-300 transition hover:border-rose-500 hover:bg-rose-500/10 hover:text-rose-400"
              >
                <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
                  <ArrowLeft size={16} strokeWidth={2} />
                </span>
                {t("idleSignOut")}
              </button>

              {/* Seguir conectado → flecha a la derecha */}
              <button
                ref={stayRef}
                type="button"
                onClick={onStay}
                className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-cyan-950/40 transition hover:bg-cyan-500"
              >
                {t("idleStay")}
                <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
                  <ArrowRight size={16} strokeWidth={2} />
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}