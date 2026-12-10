import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, MessageCircle, Minus, Send } from "lucide-react";
import { useKeyboardInset } from "../../lib/useKeyboardInset";
import { api, ApiError } from "../../lib/api";
import { useAuth } from "../../auth/AuthContext";
import { useI18n } from "../../i18n/I18nContext";
import { techiText } from "../../i18n/techiContent";
import { Avatar } from "../Avatar";
import type { ChatMessage, InboxThread } from "../../types/api";

/** Debe coincidir con REQUEST_TTL_SECONDS del backend. */
const REQUEST_TTL_MS = 90_000;
const INBOX_POLL_MS = 5000;
const THREAD_POLL_MS = 2500;

/** SQLite "YYYY-MM-DD HH:MM:SS" (UTC) → ms. */
function sqliteMs(value: string): number {
  return Date.parse(value.replace(" ", "T") + "Z");
}

/**
 * Panel del entrevistador: recibe solicitudes de chat de los participantes (aceptar / rechazar)
 * y conversa con ellos en vivo. Solo se monta para usuarios con rol de entrevistador.
 */
export function InterviewerChatDock() {
  const { user } = useAuth();
  const { lang } = useI18n();
  const t = useCallback(
    (key: Parameters<typeof techiText>[1], params?: Record<string, string | number>) =>
      techiText(lang, key, params),
    [lang]
  );

  const keyboardInset = useKeyboardInset();
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set()); // solicitudes ya respondidas
  const [openId, setOpenId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>({});
  const [ended, setEnded] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const lastIds = useRef<Record<string, number>>({});
  const names = useRef<Record<string, string>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openIdRef = useRef(openId);
  const panelOpenRef = useRef(panelOpen);
  openIdRef.current = openId;
  panelOpenRef.current = panelOpen;

  const myName = user?.display_name ?? "";

  // ── Bandeja: consulta periódica (también sirve de "latido" de disponibilidad) ──
  const refreshInbox = useCallback(async () => {
    try {
      const res = await api.chatInbox();
      res.threads.forEach((th) => {
        names.current[th.id] = th.participant_name;
      });
      setThreads(res.threads);
    } catch {
      /* error transitorio */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const loop = async () => {
      await refreshInbox();
      if (!cancelled) timer = window.setTimeout(loop, INBOX_POLL_MS);
    };
    void loop();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [refreshInbox]);

  const requests = useMemo(
    () => threads.filter((th) => th.status === "requested" && !hidden.has(th.id)),
    [threads, hidden]
  );

  // Cuenta regresiva de las solicitudes (barra) y reloj
  useEffect(() => {
    if (requests.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [requests.length]);

  // Pestaña del navegador: avisa cuando hay solicitudes pendientes
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s/, "");
    document.title = requests.length > 0 ? `(${requests.length}) ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [requests.length]);

  // Conversaciones activas (más la que acaba de terminar y sigue abierta en pantalla)
  const active = useMemo(() => {
    const list = threads.filter((th) => th.status === "active");
    if (openId && ended[openId] && !list.some((th) => th.id === openId)) {
      list.push({
        id: openId,
        participant_name: names.current[openId] ?? "",
        status: "active",
        created_at: "",
        unread: 0,
        last_message_id: null,
      });
    }
    return list;
  }, [threads, openId, ended]);

  // Si la conversación abierta desaparece de la bandeja, el participante la terminó:
  // se queda visible en solo lectura hasta que el entrevistador la cierre.
  useEffect(() => {
    if (!openId) return;
    const known = threads.some((th) => th.id === openId);
    if (!known && !ended[openId]) {
      setEnded((prev) => ({ ...prev, [openId]: true }));
    }
  }, [threads, openId, ended]);

  // ── Mensajes de la conversación abierta ──
  useEffect(() => {
    if (!openId || !panelOpen) return;
    const id = openId;
    let cancelled = false;
    let timer: number | undefined;

    const tick = async () => {
      try {
        const res = await api.chatInterviewerMessages(id, lastIds.current[id] ?? 0);
        if (cancelled) return;
        if (res.messages.length > 0) {
          lastIds.current[id] = res.messages[res.messages.length - 1].id;
          setMessages((prev) => {
            const known = new Set((prev[id] ?? []).map((m) => m.id));
            const add = res.messages.filter((m) => !known.has(m.id));
            return add.length ? { ...prev, [id]: [...(prev[id] ?? []), ...add] } : prev;
          });
        }
        if (res.status !== "active") {
          setEnded((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
          return; // conversación terminada: dejamos de consultar
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === "NOT_FOUND") {
          // La conversación ya no existe (el participante la borró o venció el enlace)
          setEnded((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
          return;
        }
        /* error transitorio */
      }
      if (!cancelled) timer = window.setTimeout(tick, document.hidden ? 8000 : THREAD_POLL_MS);
    };
    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [openId, panelOpen]);

  // Scroll al último mensaje
  const currentMessages = openId ? messages[openId] ?? [] : [];
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [currentMessages.length, openId, panelOpen]);

  // ── Acciones ──
  const sendText = useCallback(async (id: string, text: string) => {
    const body = text.trim();
    if (!body) return;
    try {
      const sent = await api.chatInterviewerSend(id, body);
      setMessages((prev) => {
        const list = prev[id] ?? [];
        return list.some((m) => m.id === sent.id) ? prev : { ...prev, [id]: [...list, sent] };
      });
    } catch {
      /* si falla, el entrevistador puede reintentar */
    }
  }, []);

  const accept = async (th: InboxThread) => {
    setBusy(th.id);
    try {
      await api.chatAccept(th.id);
      setHidden((prev) => new Set(prev).add(th.id));
      // Pasa a "activa" sin esperar a la siguiente consulta de la bandeja
      setThreads((prev) => prev.map((x) => (x.id === th.id ? { ...x, status: "active" as const } : x)));
      names.current[th.id] = th.participant_name;
      lastIds.current[th.id] = 0;
      setOpenId(th.id);
      setPanelOpen(true);
      // Saludo por defecto
      await sendText(th.id, t("quickGreeting", { me: myName }));
      void refreshInbox();
      window.setTimeout(() => inputRef.current?.focus(), 300);
    } catch {
      // La solicitud venció o ya no está disponible
      setHidden((prev) => new Set(prev).add(th.id));
      void refreshInbox();
    } finally {
      setBusy(null);
    }
  };

  const decline = async (th: InboxThread) => {
    setBusy(th.id);
    setHidden((prev) => new Set(prev).add(th.id));
    try {
      await api.chatDecline(th.id);
    } catch {
      /* ignore */
    } finally {
      setBusy(null);
      void refreshInbox();
    }
  };

  const endChat = async () => {
    if (!openId) return;
    const id = openId;
    if (!ended[id]) {
      try {
        await api.chatInterviewerClose(id);
      } catch {
        /* ignore */
      }
    }
    setEnded((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    // Pasa a otra conversación activa, si la hay
    const next = threads.find((th) => th.status === "active" && th.id !== id);
    setThreads((prev) => prev.filter((th) => th.id !== id));
    setOpenId(next ? next.id : null);
    setPanelOpen(!!next);
    void refreshInbox();
  };

  const submit = async () => {
    if (!openId || ended[openId]) return;
    const text = input;
    if (!text.trim()) return;
    setInput("");
    await sendText(openId, text);
  };

  const openPanel = () => {
    const first = openId ?? active[0]?.id ?? null;
    if (first) {
      setOpenId(first);
      setPanelOpen(true);
    }
  };

  const totalUnread = active.reduce((sum, th) => sum + (panelOpen && th.id === openId ? 0 : th.unread), 0);
  const currentThread = active.find((th) => th.id === openId) ?? null;
  const currentName = (openId && (currentThread?.participant_name || names.current[openId])) || "";
  const isEnded = !!(openId && ended[openId]);

  const quickReplies = [
    t("quickGreeting", { me: myName }),
    t("quickWait"),
    t("quickContinue"),
    t("quickThanks"),
  ];

  return (
    <>
      {/* Notificaciones de solicitud */}
      {requests.length > 0 && (
        <div className="fixed right-4 top-[6.75rem] z-[55] flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-3">
          {requests.map((th) => {
            const remaining = Math.max(0, REQUEST_TTL_MS - (now - sqliteMs(th.created_at)));
            const pct = Math.min(100, Math.max(0, (remaining / REQUEST_TTL_MS) * 100));
            return (
              <div
                key={th.id}
                className="tie-pop-in overflow-hidden rounded-2xl border border-cyan-500/30 bg-zinc-900/95 shadow-2xl shadow-black/50 backdrop-blur"
                role="alert"
              >
                <div className="flex items-start gap-3 p-4">
                  <div className="relative">
                    <Avatar name={th.participant_name} size={38} />
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-zinc-900 bg-cyan-500 text-white">
                      <MessageCircle size={8} />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug text-zinc-50">
                      {t("wantsToTalk", { name: th.participant_name })}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={busy === th.id}
                        onClick={() => void decline(th)}
                        className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
                      >
                        {t("decline")}
                      </button>
                      <button
                        type="button"
                        disabled={busy === th.id}
                        onClick={() => void accept(th)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-50"
                      >
                        <Check size={13} />
                        {t("accept")}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="h-0.5 bg-zinc-800">
                  <div
                    className="h-full bg-cyan-500/70 transition-[width] duration-1000 ease-linear"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Botón flotante cuando el panel está minimizado y hay conversaciones */}
      {!panelOpen && active.length > 0 && (
        <button
          type="button"
          onClick={openPanel}
          aria-label={t("activeChats")}
          title={t("activeChats")}
          className="tie-pop-in fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-lg shadow-emerald-900/40 transition hover:scale-105"
        >
          <MessageCircle size={26} />
          {totalUnread > 0 && (
            <span
              className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white"
              aria-label={`${totalUnread} ${t("unreadAria")}`}
            >
              {totalUnread > 9 ? "9+" : totalUnread}
            </span>
          )}
        </button>
      )}

      {/* Panel de conversación */}
      {panelOpen && openId && (
        <div
          className="tie-chat-in fixed right-5 z-40 flex w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-emerald-500/25 bg-zinc-900 shadow-2xl shadow-black/60 sm:w-[23.5rem]"
          style={{
        bottom: `calc(1.25rem + ${keyboardInset}px)`,
        height: `min(34rem, calc(100dvh - ${keyboardInset}px - 2.5rem))`,
      }}
      role="dialog"
          aria-label={t("chatWith", { name: currentName })}
        >
          <div className="flex items-center gap-3 border-b border-zinc-800 bg-emerald-500/[0.07] px-4 py-3">
            <Avatar name={currentName} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-zinc-50">{currentName}</p>
              <p className="flex items-center gap-1.5 truncate text-[11px] text-zinc-400">
                <span className={`h-1.5 w-1.5 rounded-full ${isEnded ? "bg-zinc-500" : "bg-emerald-400"}`} />
                {isEnded ? t("participantEnded") : t("online")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void endChat()}
              className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/10"
            >
              {t("endChat")}
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              aria-label={t("minimize")}
              title={t("minimize")}
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Minus size={18} />
            </button>
          </div>

          {/* Pestañas si hay varios participantes */}
          {active.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-800 px-3 py-2">
              {active.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setOpenId(th.id)}
                  className={`relative flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                    th.id === openId
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                      : "border-zinc-700 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {th.participant_name || names.current[th.id]}
                  {th.id !== openId && th.unread > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-label={t("unreadAria")} />
                  )}
                </button>
              ))}
            </div>
          )}

          <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
            {currentMessages.length === 0 && (
              <p className="py-6 text-center text-xs text-zinc-500">{t("emptyThread")}</p>
            )}
            {currentMessages.map((m) => {
              const mine = m.sender === "interviewer";
              return (
                <div key={m.id} className={`tie-msg-in flex ${mine ? "justify-end" : ""}`}>
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap break-words px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      mine
                        ? "rounded-2xl rounded-tr-md bg-emerald-600 text-white"
                        : "rounded-2xl rounded-tl-md border border-zinc-700/60 bg-zinc-800/80 text-zinc-100"
                    }`}
                  >
                    {m.body}
                  </div>
                </div>
              );
            })}
            {isEnded && (
              <div className="flex items-center gap-2 py-1 text-[11px] text-zinc-500">
                <span className="h-px flex-1 bg-zinc-800" />
                <span>{t("participantEnded")}</span>
                <span className="h-px flex-1 bg-zinc-800" />
              </div>
            )}
          </div>

          {/* Respuestas rápidas */}
          {!isEnded && (
            <div className="flex gap-1.5 overflow-x-auto border-t border-zinc-800 px-3 py-2">
              {quickReplies.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendText(openId, q)}
                  className="shrink-0 rounded-full border border-zinc-700 bg-zinc-800/50 px-3 py-1 text-[11px] text-zinc-300 transition hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-100"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 border-t border-zinc-800 bg-zinc-900 p-2.5">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submit();
                }
              }}
              maxLength={500}
              disabled={isEnded}
              placeholder={t("typeMessage")}
              className="h-9 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-emerald-500 disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => void submit()}
              disabled={!input.trim() || isEnded}
              aria-label={t("send")}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
