import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Cpu,
  Languages,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Send,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useKeyboardInset } from "../../lib/useKeyboardInset";
import { api, ApiError } from "../../lib/api";
import { useI18n } from "../../i18n/I18nContext";
import { FAQ_VISIBLE, techiFaqs, techiText, type TechiFaq } from "../../i18n/techiContent";
import type { ChatMessage, ChatPollResult } from "../../types/api";
import type { Language } from "../../i18n/translations";
import { HINT_KEY, NAME_KEY, THREAD_KEY } from "../../lib/techiSession";

interface Props {
  /** Token del enlace que le compartió el entrevistador. */
  inviteToken: string;
  /** Nombre del participante si ya lo escribió (durante la prueba). */
  candidateName?: string;
  /** true = su enlace no funciona (vencido, regenerado o inválido). */
  linkProblem?: boolean;
}

type Mode = "ai" | "askName" | "requesting" | "human";

interface Msg {
  key: string;
  from: "techi" | "me" | "human" | "system";
  text: string;
  /** id del mensaje en el servidor (solo chat con el entrevistador). */
  serverId?: number;
}


function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeSession(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

/** Chip de IA: avatar de TECHI. */
function TechiAvatar({ size = 36, pulse = false }: { size?: number; pulse?: boolean }) {
  return (
    <span
      className="relative flex shrink-0 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Cpu size={Math.round(size * 0.5)} />
      <span
        className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-zinc-900 bg-emerald-400 ${
          pulse ? "animate-pulse" : ""
        }`}
      />
    </span>
  );
}

function TypingDots({ label }: { label: string }) {
  return (
    <div className="tie-msg-in flex" role="status" aria-label={label}>
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-zinc-700/60 bg-zinc-800/80 px-3.5 py-3">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="tie-dot h-1.5 w-1.5 rounded-full bg-cyan-300"
            style={{ animationDelay: `${i * 160}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * TECHI: agente IA para participantes que llegaron por enlace del entrevistador.
 * Responde preguntas frecuentes al instante, contesta preguntas libres con IA y permite
 * pasar a un chat en vivo con el entrevistador.
 */
export function TechiChat({ inviteToken, candidateName, linkProblem = false }: Props) {
  const { lang: appLang } = useI18n();
  // Idioma del chat (lo que habla TECHI): arranca con el de la app y se cambia con el botón ES/EN
  const [lang, setLang] = useState<Language>(appLang);
  useEffect(() => {
    setLang(appLang);
  }, [appLang]);
  const t = useCallback(
    (key: Parameters<typeof techiText>[1], params?: Record<string, string | number>) =>
      techiText(lang, key, params),
    [lang]
  );

  const keyboardInset = useKeyboardInset();
  const [open, setOpen] = useState(false);
  const [hintSeen, setHintSeen] = useState(() => readSession(HINT_KEY) === "1");
  const [mode, setMode] = useState<Mode>("ai");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [faqExpanded, setFaqExpanded] = useState(false);
  // Tras la primera pregunta, las frecuentes quedan plegadas bajo su título
  const [faqOpen, setFaqOpen] = useState(false);
  const [asked, setAsked] = useState<string[]>([]);
  const [unread, setUnread] = useState(0);
  const [interviewerName, setInterviewerName] = useState("");
  const [name, setName] = useState<string>(() => candidateName?.trim() || readSession(NAME_KEY) || "");
  const [threadId, setThreadId] = useState<string | null>(() => readSession(THREAD_KEY));

  const keyCounter = useRef(0);
  const lastServerId = useRef(0);
  const seenServerIds = useRef<Set<number>>(new Set());
  const modeRef = useRef<Mode>(mode);
  const openRef = useRef(open);
  const messagesRef = useRef<Msg[]>(messages);
  const scrollRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  modeRef.current = mode;
  openRef.current = open;
  messagesRef.current = messages;

  // Al cerrar el sistema (o recargar), la conversación se borra del servidor
  useEffect(() => {
    const onHide = () => {
      const id = readSession(THREAD_KEY);
      if (id) void api.chatDelete(id, true).catch(() => undefined);
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  // Si el participante ya escribió su nombre en la prueba, lo usamos
  useEffect(() => {
    const n = candidateName?.trim();
    if (n) {
      setName(n);
      writeSession(NAME_KEY, n);
    }
  }, [candidateName]);

  const faqs = useMemo(() => techiFaqs(lang, linkProblem), [lang, linkProblem]);
  const remaining = useMemo(() => faqs.filter((f) => !asked.includes(f.id)), [faqs, asked]);
  const visibleFaqs = remaining.slice(0, FAQ_VISIBLE);
  const moreFaqs = remaining.slice(FAQ_VISIBLE);

  const toggleLang = () => {
    const next: Language = lang === "es" ? "en" : "es";
    setLang(next);
    if (messagesRef.current.length > 0) push("system", techiText(next, "langChanged"));
  };

  // ── Utilidades de mensajes ──
  const nextKey = () => `m${++keyCounter.current}`;
  const push = useCallback((from: Msg["from"], text: string, serverId?: number) => {
    setMessages((prev) => [...prev, { key: nextKey(), from, text, serverId }]);
  }, []);

  // ── Scroll al último mensaje ──
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, typing, mode, open, faqExpanded]);

  // ── Cierra el menú ⋯ al hacer clic fuera ──
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  // ── Abrir / cerrar ──
  const openChat = () => {
    setOpen(true);
    setUnread(0);
    setHintSeen(true);
    writeSession(HINT_KEY, "1");
    window.setTimeout(() => inputRef.current?.focus(), 280);
  };

  // ── Conversación con el entrevistador: estado del hilo ──
  const clearThread = useCallback(() => {
    writeSession(THREAD_KEY, null);
    setThreadId(null);
    lastServerId.current = 0;
    seenServerIds.current = new Set();
  }, []);

  const applyPoll = useCallback(
    (res: ChatPollResult) => {
      if (res.interviewer_name) setInterviewerName(res.interviewer_name);

      // Mensajes nuevos del servidor
      const fresh = res.messages.filter((m) => !seenServerIds.current.has(m.id));
      if (res.messages.length > 0) {
        lastServerId.current = res.messages[res.messages.length - 1].id;
      }

      const current = modeRef.current;

      if (res.status === "active" && current === "requesting") {
        setMode("human");
        setMessages((prev) => [
          ...prev,
          { key: nextKey(), from: "system", text: t("connected", { name: res.interviewer_name || t("interviewerRole") }) },
        ]);
      }

      if (fresh.length > 0) {
        fresh.forEach((m) => seenServerIds.current.add(m.id));
        setMessages((prev) => [
          ...prev,
          ...fresh.map<Msg>((m) => ({
            key: nextKey(),
            from: m.sender === "interviewer" ? "human" : "me",
            text: m.body,
            serverId: m.id,
          })),
        ]);
        if (!openRef.current && fresh.some((m) => m.sender === "interviewer")) {
          setUnread((n) => n + fresh.filter((m) => m.sender === "interviewer").length);
        }
      }

      if (res.status === "declined" || res.status === "expired") {
        if (current === "requesting") {
          setMode("ai");
          clearThread();
          push("techi", t("unavailable"));
        }
      } else if (res.status === "closed") {
        if (current === "human") {
          setMode("ai");
          clearThread();
          push("system", t("closedByInterviewer"));
          push("techi", t("techiBack"));
        } else if (current === "requesting") {
          setMode("ai");
          clearThread();
          push("techi", t("unavailable"));
        }
      }
    },
    [clearThread, push, t]
  );

  // Al montar: si quedó un hilo abierto (recarga de página), lo retomamos
  useEffect(() => {
    const stored = readSession(THREAD_KEY);
    if (!stored) return;
    let cancelled = false;
    api
      .chatPoll(stored, 0)
      .then((res) => {
        if (cancelled) return;
        if (res.status === "active") {
          setMode("human");
          setInterviewerName(res.interviewer_name);
          const restored = res.messages.map<Msg>((m) => ({
            key: nextKey(),
            from: m.sender === "interviewer" ? "human" : "me",
            text: m.body,
            serverId: m.id,
          }));
          res.messages.forEach((m) => seenServerIds.current.add(m.id));
          if (res.messages.length > 0) lastServerId.current = res.messages[res.messages.length - 1].id;
          setMessages([
            { key: nextKey(), from: "system", text: t("connected", { name: res.interviewer_name || t("interviewerRole") }) },
            ...restored,
          ]);
        } else if (res.status === "requested") {
          setMode("requesting");
          setInterviewerName(res.interviewer_name);
        } else {
          clearThread();
        }
      })
      .catch(() => {
        if (!cancelled) clearThread();
      });
    return () => {
      cancelled = true;
    };
    // solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Consulta periódica mientras hay solicitud o conversación en curso ──
  useEffect(() => {
    if (!threadId || (mode !== "requesting" && mode !== "human")) return;
    let cancelled = false;
    let timer: number | undefined;

    const tick = async () => {
      try {
        const res = await api.chatPoll(threadId, lastServerId.current);
        if (cancelled) return;
        applyPoll(res);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === "NOT_FOUND") {
          // El hilo ya no existe: volvemos con TECHI
          if (modeRef.current !== "ai") {
            setMode("ai");
            clearThread();
          }
          return;
        }
        /* error transitorio: se reintenta */
      }
      if (cancelled) return;
      const delay = document.hidden ? 8000 : openRef.current ? 2500 : 5000;
      timer = window.setTimeout(tick, delay);
    };

    timer = window.setTimeout(tick, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [threadId, mode, applyPoll, clearThread]);

  // ── TECHI (IA) ──
  const askFaq = (faq: TechiFaq) => {
    if (typing) return;
    setFaqOpen(false);
    setFaqExpanded(false);
    setAsked((prev) => [...prev, faq.id]);
    push("me", faq.q);
    setTyping(true);
    window.setTimeout(() => {
      push("techi", faq.a);
      setTyping(false);
    }, 650);
  };

  const askAi = async (text: string) => {
    const history = messagesRef.current
      .filter((m) => m.from === "techi" || m.from === "me")
      .slice(-6)
      .map((m) => ({
        role: m.from === "me" ? ("user" as const) : ("assistant" as const),
        content: m.text.slice(0, 800),
      }));
    push("me", text);
    setTyping(true);
    try {
      const res = await api.techiAsk({ token: inviteToken, message: text, lang, history });
      push("techi", res.reply);
    } catch {
      push("techi", t("error"));
    } finally {
      setTyping(false);
    }
  };

  // ── Hablar con el entrevistador ──
  const startRequest = async (who: string) => {
    setMode("requesting");
    try {
      const res = await api.chatRequest({ token: inviteToken, name: who });
      if (!res.available || !res.thread) {
        setMode("ai");
        push("techi", t("unavailable"));
        return;
      }
      lastServerId.current = 0;
      seenServerIds.current = new Set();
      writeSession(THREAD_KEY, res.thread.id);
      setThreadId(res.thread.id);
      setInterviewerName(res.thread.interviewer_name);
    } catch {
      setMode("ai");
      push("techi", t("error"));
    }
  };

  const talkToInterviewer = () => {
    setMenuOpen(false);
    if (name.trim()) {
      void startRequest(name.trim());
    } else {
      setMode("askName");
      push("techi", t("askName"));
      window.setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const leaveHuman = async (note: "cancel" | "back") => {
    setMenuOpen(false);
    const id = threadId;
    setMode("ai");
    clearThread();
    push("system", note === "cancel" ? t("cancelled") : t("leftHuman"));
    if (note === "back") push("techi", t("techiBack"));
    if (id) {
      try {
        await api.chatClose(id);
      } catch {
        /* ignore */
      }
    }
  };

  // ── Enviar ──
  const submit = async () => {
    const text = input.trim();
    if (!text) return;

    if (mode === "askName") {
      const who = text.slice(0, 40);
      setInput("");
      setName(who);
      writeSession(NAME_KEY, who);
      push("me", who);
      void startRequest(who);
      return;
    }
    if (mode === "requesting" || typing) return;

    if (mode === "human" && threadId) {
      setInput("");
      try {
        const sent: ChatMessage = await api.chatSend(threadId, text);
        seenServerIds.current.add(sent.id);
        push("me", sent.body, sent.id);
      } catch (err) {
        // Si la conversación ya terminó, el siguiente ciclo de consulta lo reflejará
        void err;
        setInput(text);
        push("system", t("sendError"));
      }
      return;
    }

    setInput("");
    await askAi(text);
  };

  // ── Presentación ──
  const humanLike = mode === "human" || mode === "requesting";
  const title = humanLike ? interviewerName || t("interviewerRole") : t("title");
  const subtitle =
    mode === "human" ? t("subtitleHuman") : mode === "requesting" ? t("subtitleRequesting") : t("subtitleAi");
  const placeholder =
    mode === "askName" ? t("placeholderName") : mode === "human" ? t("placeholderHuman") : t("placeholderAi");
  const firstName = name.trim().split(/\s+/)[0] ?? "";

  if (!open) {
    return (
      <div className="fixed bottom-5 right-5 z-40 flex items-center gap-3">
        {!hintSeen && (
          <span className="tie-msg-in hidden rounded-xl border border-cyan-500/30 bg-zinc-900/95 px-3 py-2 text-xs text-zinc-200 shadow-lg shadow-black/40 sm:block">
            {t("hint")}
          </span>
        )}
        <button
          type="button"
          onClick={openChat}
          aria-label={t("open")}
          title={t("open")}
          className="tie-pop-in relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-cyan-700 text-white shadow-lg shadow-cyan-900/40 transition hover:scale-105 hover:shadow-cyan-500/30"
        >
          {!hintSeen && <span className="tie-ring pointer-events-none absolute inset-0 rounded-2xl border border-cyan-300/60" />}
          <MessageCircle size={26} />
          <span className="absolute -right-2 -top-2 flex items-center gap-0.5 rounded-full border border-cyan-400/60 bg-zinc-950 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-cyan-300">
            <Cpu size={9} />
            IA
          </span>
          {unread > 0 && (
            <span
              className="absolute -left-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white"
              aria-label={`${unread} ${t("unreadAria")}`}
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className="tie-chat-in fixed right-5 z-40 flex w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-cyan-500/25 bg-zinc-900 shadow-2xl shadow-black/60 sm:w-[23.5rem]"
      style={{
        bottom: `calc(1.25rem + ${keyboardInset}px)`,
        height: `min(34rem, calc(100dvh - ${keyboardInset}px - 2.5rem))`,
      }}
      role="dialog"
      aria-label={t("title")}
    >
      {/* Cabecera */}
      <div
        className={`flex items-center gap-3 border-b border-zinc-800 px-4 py-3 transition-colors ${
          humanLike ? "bg-emerald-500/[0.07]" : "bg-gradient-to-r from-cyan-500/10 to-transparent"
        }`}
      >
        {humanLike ? (
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300">
            <User size={18} />
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-zinc-900 ${
                mode === "human" ? "bg-emerald-400" : "animate-pulse bg-amber-400"
              }`}
            />
          </span>
        ) : (
          <TechiAvatar pulse />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold text-zinc-50">{title}</p>
            {!humanLike && (
              <span className="flex items-center gap-0.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-px text-[9px] font-bold tracking-wide text-cyan-300">
                <Cpu size={8} /> IA
              </span>
            )}
          </div>
          <p className="truncate text-[11px] text-zinc-400">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={t("close")}
          title={t("minimize")}
          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
        >
          <X size={18} />
        </button>
      </div>

      {/* Mensajes */}
      <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
        {/* Presentación de TECHI */}
        <div className="tie-msg-in flex">
          <div className="max-w-[88%] rounded-2xl rounded-tl-md border border-zinc-700/60 bg-zinc-800/80 px-3.5 py-2.5 text-[13px] leading-relaxed text-zinc-100">
            {linkProblem ? t("introLink") : t("intro", { name: firstName ? `, ${firstName}` : "" })}
          </div>
        </div>

        {messages.map((m) => {
          if (m.from === "system") {
            return (
              <div key={m.key} className="tie-msg-in flex items-center gap-2 py-1 text-[11px] text-zinc-500">
                <span className="h-px flex-1 bg-zinc-800" />
                <span>{m.text}</span>
                <span className="h-px flex-1 bg-zinc-800" />
              </div>
            );
          }
          const mine = m.from === "me";
          const human = m.from === "human";
          return (
            <div key={m.key} className={`tie-msg-in flex ${mine ? "justify-end" : ""}`}>
              <div
                className={`max-w-[88%] whitespace-pre-wrap break-words px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  mine
                    ? "rounded-2xl rounded-tr-md bg-cyan-600 text-white"
                    : human
                      ? "rounded-2xl rounded-tl-md border border-emerald-500/30 bg-emerald-500/10 text-zinc-100"
                      : "rounded-2xl rounded-tl-md border border-zinc-700/60 bg-zinc-800/80 text-zinc-100"
                }`}
              >
                {m.text}
              </div>
            </div>
          );
        })}

        {typing && <TypingDots label={t("typing")} />}

        {/* Preguntas frecuentes: visibles al inicio; después, plegadas bajo su título */}
        {mode === "ai" && remaining.length > 0 && !typing && (
          <div className="tie-msg-in space-y-2 pt-1">
            {messages.length === 0 ? (
              <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                <Sparkles size={12} className="text-cyan-400" />
                {t("faqTitle")}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFaqOpen((v) => !v);
                  setFaqExpanded(false);
                }}
                aria-expanded={faqOpen}
                className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-zinc-500 transition hover:text-cyan-300"
              >
                <Sparkles size={12} className="text-cyan-400" />
                {t("faqTitle")}
                <ChevronDown
                  size={13}
                  className={`transition-transform duration-200 ${faqOpen ? "rotate-180" : ""}`}
                />
              </button>
            )}

            {(messages.length === 0 || faqOpen) && (
              <div className={`space-y-2 ${messages.length > 0 ? "tie-pop-in" : ""}`}>
                <div className="flex flex-col gap-1.5">
                  {visibleFaqs.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => askFaq(f)}
                      className="rounded-xl border border-zinc-700 bg-zinc-800/50 px-3 py-2 text-left text-xs text-zinc-200 transition hover:border-cyan-500/50 hover:bg-cyan-500/10 hover:text-cyan-100"
                    >
                      {f.q}
                    </button>
                  ))}
                </div>

                {moreFaqs.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setFaqExpanded((v) => !v)}
                      aria-expanded={faqExpanded}
                      className="flex items-center gap-1 text-xs font-medium text-cyan-400 transition hover:text-cyan-300"
                    >
                      {faqExpanded ? t("faqLess") : t("faqMore", { n: moreFaqs.length })}
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 ${faqExpanded ? "rotate-180" : ""}`}
                      />
                    </button>
                    {faqExpanded && (
                      <div className="tie-pop-in max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-1.5">
                        {moreFaqs.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => askFaq(f)}
                            className="w-full rounded-lg px-2.5 py-2 text-left text-xs text-zinc-300 transition hover:bg-cyan-500/10 hover:text-cyan-100"
                          >
                            {f.q}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Solicitud en curso */}
        {mode === "requesting" && (
          <div className="tie-msg-in flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-3">
            <Loader2 size={18} className="shrink-0 animate-spin text-emerald-300" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-zinc-100">{t("requesting")}</p>
              <p className="text-[11px] text-zinc-400">{t("requestingHint")}</p>
            </div>
            <button
              type="button"
              onClick={() => void leaveHuman("cancel")}
              className="shrink-0 text-[11px] font-medium text-zinc-400 underline-offset-2 transition hover:text-zinc-200 hover:underline"
            >
              {t("cancelRequest")}
            </button>
          </div>
        )}
      </div>

      {/* Entrada de texto */}
      <div className="relative flex items-center gap-2 border-t border-zinc-800 bg-zinc-900 p-2.5">
        {/* Columna izquierda: ⋯ arriba y, justo debajo, el idioma de TECHI */}
        <div className="flex flex-col items-center gap-0.5">
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={t("options")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-6 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <MoreHorizontal size={18} />
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="tie-pop-in absolute bottom-full left-0 z-10 mb-2 w-56 rounded-xl border border-zinc-700 bg-zinc-900 p-1 shadow-xl shadow-black/50"
              style={{ transformOrigin: "bottom left" }}
            >
              {mode === "ai" || mode === "askName" ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={talkToInterviewer}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-zinc-200 transition hover:bg-zinc-800"
                >
                  <User size={15} className="text-emerald-400" />
                  {t("talkInterviewer")}
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void leaveHuman(mode === "requesting" ? "cancel" : "back")}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-zinc-200 transition hover:bg-zinc-800"
                >
                  <Cpu size={15} className="text-cyan-400" />
                  {mode === "requesting" ? t("cancelRequest") : t("backToTechi")}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Idioma de TECHI: botoncito justo debajo de los ⋯ */}
        {!humanLike && (
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t("langToggle")}
            title={t("langToggle")}
            className="flex items-center gap-0.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-cyan-300 transition hover:border-cyan-400 hover:bg-cyan-500/25"
          >
            <Languages size={8} /> {lang.toUpperCase()}
          </button>
        )}
        </div>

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
          maxLength={mode === "askName" ? 40 : 500}
          disabled={mode === "requesting"}
          placeholder={mode === "requesting" ? t("requesting") : placeholder}
          className="h-9 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-cyan-500 disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!input.trim() || mode === "requesting" || typing}
          aria-label={t("send")}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-600 text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}

