import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { BrandMark } from "./BrandMark";

export type TransitionKind =
  | "enter-control" // entrevistador → centro de control (barra de carga)
  | "logout-interviewer" // entrevistador sale (barra de carga)
  | "finish-interview" // participante termina su prueba (barra de carga)
  | "leave-interview" // participante por enlace sale de la prueba → vuelve a la pantalla del enlace
  | "login-practice" // usuario de práctica inicia sesión (fondo difuminado)
  | "welcome-practice" // registro sin empresa (fondo difuminado)
  | "logout-practice"; // usuario de práctica sale (fondo difuminado)

interface Props {
  kind: TransitionKind;
  message: string;
  /** Línea secundaria, más pequeña, bajo el mensaje. */
  subMessage?: string;
  /** Duración de la carga en ms. Por defecto: 7 s con barra, 2,2 s con fondo difuminado. */
  durationMs?: number;
  /** true = ya terminó: la pantalla se disuelve para dejar ver el sistema que aparece detrás. */
  leaving?: boolean;
  /** Se llama cuando la carga llega al 100 %. */
  onDone: () => void;
}

/** Pausa con el 100 % a la vista antes de terminar. */
const HOLD_MS = 400;

const easeInOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;

/**
 * Pantalla de transición: logo grande que gira + frase + barra de carga (entrevistador),
 * o logo + frase sobre el fondo difuminado (práctica).
 */
export function TransitionOverlay({ kind, message, subMessage, durationMs, leaving = false, onDone }: Props) {
  const isBar =
    kind === "enter-control" ||
    kind === "logout-interviewer" ||
    kind === "finish-interview" ||
    kind === "leave-interview";
  const total = durationMs ?? (isBar ? 7000 : 2200);

  // Solo el panel del entrevistador (entrar/salir del centro de control) tiene entrada por etapas:
  // 1) aparece el ícono sobre el fondo transparente, 2) el fondo se oscurece poco a poco,
  // 3) aparece el mensaje, 4) aparece la barra de carga y empieza a avanzar.
  // Las demás transiciones (participantes y práctica) quedan exactamente como estaban.
  const staged = kind === "enter-control" || kind === "logout-interviewer";
  const [stage, setStage] = useState(staged ? 0 : 4);
  useEffect(() => {
    if (!staged) return;
    const timers = [
      window.setTimeout(() => setStage(1), 60),
      window.setTimeout(() => setStage(2), 700),
      window.setTimeout(() => setStage(3), 1450),
      window.setTimeout(() => setStage(4), 1950),
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [staged]);
  const loadStarted = stage >= 4;

  const [progress, setProgress] = useState(0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!loadStarted) return; // la barra empieza a avanzar cuando ya apareció
    const start = performance.now();
    let raf = 0;
    let hold = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / total);
      setProgress(p);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        hold = window.setTimeout(() => onDoneRef.current(), HOLD_MS);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(hold);
    };
    // Solo al montar: la carga no debe reiniciarse si el padre se vuelve a pintar.
  }, [total, loadStarted]);

  const pct = Math.round(easeInOutSine(progress) * 100);

  return (
    <div
      className={`fixed inset-0 z-[75] flex flex-col items-center justify-center px-6 transition-all duration-[900ms] ease-out ${
        isBar
          ? staged
            ? leaving
              ? "pointer-events-none bg-zinc-950 opacity-0"
              : stage >= 2
                ? "bg-zinc-950 opacity-100 backdrop-blur-md"
                : "bg-zinc-950/0 opacity-100 backdrop-blur-none"
            : `bg-zinc-950 ${leaving ? "pointer-events-none opacity-0" : "opacity-100"}`
          : leaving
            ? "pointer-events-none bg-zinc-950/0 opacity-0 backdrop-blur-none"
            : "bg-zinc-950/70 opacity-100 backdrop-blur-md"
      }`}
      role="status"
      aria-live="polite"
    >
      <div
        className={`flex flex-col items-center transition-all duration-700 ease-out ${
          leaving ? "scale-105 opacity-0 blur-md" : "scale-100 opacity-100 blur-none"
        }`}
      >
        {staged && (
          <div className="flex flex-col items-center">
            <div
              className={`transition-all duration-700 ease-out ${
                stage >= 1 ? "scale-100 opacity-100" : "scale-75 opacity-0"
              }`}
            >
              <BrandMark size="xl" spin spinSeconds={6} />
            </div>
            <div
              className={`flex flex-col items-center transition-all duration-700 ease-out ${
                stage >= 3 ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
              }`}
            >
              <p className="mt-10 max-w-md text-center text-lg font-medium text-zinc-100">{message}</p>
              {subMessage && (
                <p className="mt-2 max-w-md text-center text-sm text-zinc-400">{subMessage}</p>
              )}
            </div>
            <div
              className={`flex flex-col items-center transition-all duration-700 ease-out ${
                stage >= 4 ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
              }`}
            >
              <div
                className="mt-7 h-1.5 w-72 overflow-hidden rounded-full bg-zinc-800"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
              >
                <div
                  className="h-full rounded-full bg-cyan-500 shadow-[0_0_12px_rgba(34,211,238,0.6)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="mt-3 text-xs tabular-nums text-zinc-500">{pct}%</span>
            </div>
          </div>
        )}

        {isBar && !staged && (
          <div className="tie-view-in flex flex-col items-center">
            <BrandMark size="xl" spin spinSeconds={6} />
            <p className="mt-10 max-w-md text-center text-lg font-medium text-zinc-100">{message}</p>
            {subMessage && (
              <p className="mt-2 max-w-md text-center text-sm text-zinc-400">{subMessage}</p>
            )}
            <div
              className="mt-7 h-1.5 w-72 overflow-hidden rounded-full bg-zinc-800"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <div
                className="h-full rounded-full bg-cyan-500 shadow-[0_0_12px_rgba(34,211,238,0.6)]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="mt-3 text-xs tabular-nums text-zinc-500">{pct}%</span>
          </div>
        )}

        {!isBar && (
          <div className="tie-view-in flex max-w-sm flex-col items-center gap-4 text-center">
            {kind === "welcome-practice" ? (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 size={36} />
              </div>
            ) : (
              <BrandMark size="md" />
            )}
            <p className="text-base font-medium text-zinc-100">{message}</p>
          </div>
        )}
      </div>
    </div>
  );
}
