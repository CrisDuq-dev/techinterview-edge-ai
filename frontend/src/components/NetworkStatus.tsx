import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Cpu, Loader2, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { netText, type NetStringKey } from "../i18n/netStrings";
import { measureNow, startNetMonitor, useNetSnapshot, type NetEventKind } from "../lib/netStatus";

type Tone = "ok" | "warn" | "bad";

const TOAST: Record<NetEventKind, { key: NetStringKey; tone: Tone }> = {
  offline: { key: "toastOffline", tone: "bad" },
  online: { key: "toastOnline", tone: "ok" },
  slow: { key: "toastSlow", tone: "warn" },
  "ai-down": { key: "toastAiDown", tone: "warn" },
  "ai-up": { key: "toastAiUp", tone: "ok" },
};

const TONE_CLASS: Record<Tone, string> = {
  ok: "border-emerald-500/40 text-emerald-300",
  warn: "border-amber-500/40 text-amber-300",
  bad: "border-rose-500/50 text-rose-300",
};
const DOT_CLASS: Record<Tone, string> = {
  ok: "bg-emerald-400",
  warn: "bg-amber-400",
  bad: "bg-rose-400",
};

const fmt = (n: number | null) => (n === null ? "—" : n >= 100 ? String(Math.round(n)) : n.toFixed(1));

export interface NetworkStatusProps {
  /**
   * Flujo de invitación (participante con TECHI visible).
   * Sube el indicador encima del FAB de chat con transición suave.
   * En el resto del sistema se mantiene abajo a la derecha (bottom-5).
   */
  elevateForChat?: boolean;
}

/**
 * Indicador pequeño de conexión, abajo a la derecha.
 * - Centro de control / práctica: bottom-5 right-5
 * - Enlace de invitación (TECHI): se anima hacia arriba del botón de chat
 * Muestra bajada/subida, avisa offline/IA, y al tocarlo muestra detalle.
 */
export function NetworkStatus({ elevateForChat = false }: NetworkStatusProps) {
  const { lang } = useI18n();
  const n = (key: NetStringKey) => netText(lang, key);
  const net = useNetSnapshot();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string; tone: Tone } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Arranca abajo y sube con animación solo cuando hay FAB de TECHI (invite).
  const [lifted, setLifted] = useState(false);

  useEffect(() => {
    startNetMonitor();
  }, []);

  useEffect(() => {
    if (!elevateForChat) {
      setLifted(false);
      return;
    }
    // Empieza abajo y sube (animación visible al entrar al enlace de invitación)
    setLifted(false);
    const t = window.setTimeout(() => setLifted(true), 120);
    return () => window.clearTimeout(t);
  }, [elevateForChat]);

  // Mensaje breve cuando algo cambia (se cae/vuelve internet, la IA…)
  const eventId = net.lastEvent?.id;
  const eventKind = net.lastEvent?.kind;
  useEffect(() => {
    if (eventId === undefined || !eventKind) return;
    const def = TOAST[eventKind];
    setToast({ id: eventId, text: netText(lang, def.key), tone: def.tone });
    const timer = window.setTimeout(() => setToast((cur) => (cur?.id === eventId ? null : cur)), 4500);
    return () => window.clearTimeout(timer);
    // el texto se fija al momento del evento
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, eventKind]);

  // Cierra el detalle al hacer clic fuera o con Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const tone: Tone = net.state === "offline" ? "bad" : net.state === "slow" ? "warn" : "ok";
  const shownTone = toast ? toast.tone : tone;
  const aiDown = net.ai === "down";

  // FAB de TECHI: bottom-5 + h-14 ≈ 4.75rem → el indicador queda ~1.5rem por encima
  const elevated = elevateForChat && lifted;

  return (
    <div
      ref={rootRef}
      className={`fixed right-5 z-[39] flex flex-col-reverse items-end gap-1.5 transition-[bottom] duration-500 ease-out ${
        elevated ? "bottom-24" : "bottom-5"
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={n("aria")}
        aria-expanded={open}
        title={n("aria")}
        className={`tie-pop-in flex items-center gap-1.5 rounded-full border bg-zinc-900/75 px-2.5 py-1 text-[10px] font-medium leading-none backdrop-blur transition hover:bg-zinc-900 ${
          toast || net.state !== "online" ? TONE_CLASS[shownTone] : "border-zinc-700/60 text-zinc-300"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[shownTone]} ${
            net.state === "offline" ? "animate-pulse" : ""
          }`}
        />
        {toast ? (
          <span key={toast.id} className="tie-msg-in whitespace-nowrap">
            {toast.text}
          </span>
        ) : net.state === "offline" ? (
          <>
            <WifiOff size={11} />
            <span className="whitespace-nowrap">{n("offline")}</span>
          </>
        ) : net.downMbps === null ? (
          <>
            <Wifi size={11} />
            <span className="whitespace-nowrap">{net.state === "slow" ? n("slow") : n("online")}</span>
          </>
        ) : (
          <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
            <span className="flex items-center gap-0.5">
              <ArrowDown size={10} />
              {fmt(net.downMbps)}
            </span>
            <span className="flex items-center gap-0.5">
              <ArrowUp size={10} />
              {fmt(net.upMbps)}
            </span>
            <span className="text-zinc-500">Mbps</span>
          </span>
        )}
        {aiDown && !toast && (
          <span className="flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
            <Cpu size={9} />
            IA
          </span>
        )}
      </button>

      {open && (
        <div className="tie-pop-in w-60 rounded-xl border border-zinc-700 bg-zinc-900/95 p-3 text-xs shadow-xl shadow-black/50 backdrop-blur">
          <p className={`mb-2 flex items-center gap-1.5 text-[11px] font-semibold ${TONE_CLASS[tone].split(" ")[1]}`}>
            {net.state === "offline" ? <WifiOff size={13} /> : <Wifi size={13} />}
            {net.state === "offline" ? n("offline") : net.state === "slow" ? n("slow") : n("online")}
          </p>

          {net.state === "offline" ? (
            <p className="mb-2 leading-relaxed text-zinc-400">{n("offlineHint")}</p>
          ) : (
            <dl className="space-y-1.5 text-zinc-300">
              <div className="flex justify-between">
                <dt className="text-zinc-500">{n("latency")}</dt>
                <dd className="tabular-nums">{net.latencyMs === null ? "—" : `${net.latencyMs} ms`}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="flex items-center gap-1 text-zinc-500">
                  <ArrowDown size={11} /> {n("download")}
                </dt>
                <dd className="tabular-nums">{net.downMbps === null ? "—" : `${fmt(net.downMbps)} Mbps`}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="flex items-center gap-1 text-zinc-500">
                  <ArrowUp size={11} /> {n("upload")}
                </dt>
                <dd className="tabular-nums">{net.upMbps === null ? "—" : `${fmt(net.upMbps)} Mbps`}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="flex items-center gap-1 text-zinc-500">
                  <Cpu size={11} /> {n("ai")}
                </dt>
                <dd
                  className={
                    net.ai === "ok" ? "text-emerald-300" : net.ai === "down" ? "text-amber-300" : "text-zinc-500"
                  }
                >
                  {net.ai === "ok" ? n("aiOk") : net.ai === "down" ? n("aiDown") : n("aiUnknown")}
                </dd>
              </div>
            </dl>
          )}

          {net.state !== "offline" && (
            <>
              <button
                type="button"
                onClick={measureNow}
                disabled={net.measuring}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/60 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-60"
              >
                {net.measuring ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                {net.measuring ? n("measuring") : n("measure")}
              </button>
              <p className="mt-2 text-[10px] text-zinc-600">{n("estimate")}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
