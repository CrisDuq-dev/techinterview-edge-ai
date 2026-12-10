import { useState, useRef, useCallback, useEffect } from "react";
import {
  Send,
  Loader2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  LogOut,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { api } from "../lib/api";
import { clearDraft, loadDraft, saveDraft } from "../lib/draft";
import type { InterviewSession, InterviewTurn } from "../types/api";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import { ScoreBar } from "../components/ScoreBar";
import { Timer } from "../components/Timer";
import { TranslationNotice } from "../components/TranslationNotice";
import { useI18n } from "../i18n/I18nContext";
import { useContentTranslator } from "../i18n/useContentTranslator";
import { useAntiCheat } from "../hooks/useAntiCheat";

interface Props {
  session: InterviewSession;
  currentTurn: InterviewTurn;
  turns: InterviewTurn[];
  onAnswered: (
    evaluated: InterviewTurn,
    next: InterviewTurn | null,
    session: InterviewSession
  ) => void;
  onExit: () => void;
  /** Salida directa cuando la prueba ya fue bloqueada por actividad sospechosa (sin pedir confirmación). */
  onExitBlocked: () => void;
  /** Dejar la prueba para después sin descartarla (solo fuera del enlace del entrevistador). */
  onPostpone?: () => void;
}

type Phase = "answering" | "submitting" | "feedback";

const MIN_ANSWER_CHARS = 5;

export function InterviewRoom({
  session,
  currentTurn,
  turns,
  onAnswered,
  onExit,
  onExitBlocked,
  onPostpone,
}: Props) {
  const { t, lang, trackLabel, difficultyLabel, errorMessage } = useI18n();

  const [answer, setAnswer] = useState("");
  const [phase, setPhase] = useState<Phase>("answering");
  const [evaluated, setEvaluated] = useState<InterviewTurn | null>(null);
  const [nextTurn, setNextTurn] = useState<InterviewTurn | null>(null);
  const [updatedSession, setUpdatedSession] = useState<InterviewSession | null>(
    null
  );
  const [showIdeal, setShowIdeal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  // Momento (reloj del navegador) en que empezó esta pregunta. Al reanudar se corrige con
  // el tiempo real que lleva según el servidor, así el temporizador no vuelve a empezar.
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [timerReady, setTimerReady] = useState(false);
  // Se vuelve true cuando se agota el tiempo (también si el envío automático falló).
  const [timeUp, setTimeUp] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleCheatBlocked = useCallback(
    (_session: InterviewSession) => {
      // La sesión ya está bloqueada en el servidor; al salir se limpia el estado activo.
    },
    []
  );

  const {
    showWarning: cheatWarning,
    showBlocked: cheatBlocked,
    reporting: cheatReporting,
    dismissWarning: dismissCheatWarning,
  } = useAntiCheat({
    sessionId: session.id,
    enabled: phase === "answering" && session.status !== "blocked",
    onBlocked: handleCheatBlocked,
  });


  // Traduce pregunta, feedback y respuesta ideal al idioma activo cuando se cambia de idioma.
  // La respuesta ideal solo se traduce si el usuario la tiene abierta (ahorra llamadas a la IA).
  const { tr, status, retry } = useContentTranslator([
    { text: currentTurn.question_topic, from: currentTurn.question_lang },
    { text: currentTurn.question_text, from: currentTurn.question_lang },
    ...(evaluated
      ? [
          { text: evaluated.feedback_strengths, from: evaluated.feedback_lang },
          { text: evaluated.feedback_gaps, from: evaluated.feedback_lang },
          ...(showIdeal
            ? [{ text: evaluated.ideal_reference_answer, from: evaluated.feedback_lang }]
            : []),
        ]
      : []),
  ]);

  // Reset when turn changes
  useEffect(() => {
    let cancelled = false;

    setAnswer(loadDraft(currentTurn.id)); // recupera el borrador si se recargó la página
    setPhase("answering");
    setEvaluated(null);
    setNextTurn(null);
    setUpdatedSession(null);
    setShowIdeal(false);
    setError(null);
    setElapsed(0);
    setTimeUp(false);
    setTimerReady(false);
    setStartedAt(Date.now());
    textareaRef.current?.focus();

    // Le pregunta al servidor cuánto tiempo lleva esta pregunta en pantalla.
    // Si no hay conexión, se usa el reloj local (el temporizador empieza de cero).
    api
      .startTurn(session.id, currentTurn.id)
      .then(({ elapsed_seconds }) => {
        if (!cancelled) setStartedAt(Date.now() - elapsed_seconds * 1000);
      })
      .catch(() => {
        /* sin servidor: se mantiene el reloj local */
      })
      .finally(() => {
        if (!cancelled) setTimerReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTurn.id, session.id]);

  // Elapsed timer (always)
  useEffect(() => {
    if (phase !== "answering") return;
    const tick = () => setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase, startedAt]);

  // Guarda el borrador (con un pequeño retraso para no escribir en cada tecla)
  useEffect(() => {
    if (phase !== "answering") return;
    const id = setTimeout(() => saveDraft(currentTurn.id, answer), 400);
    return () => clearTimeout(id);
  }, [answer, phase, currentTurn.id]);

  const submit = useCallback(
    async (forceEmpty = false) => {
      if (phase !== "answering") return;
      const text = forceEmpty
        ? answer || t("timeExpiredNoAnswer")
        : answer;
      if (!forceEmpty && text.trim().length < MIN_ANSWER_CHARS) {
        setError(t("answerTooShort", { min: MIN_ANSWER_CHARS }));
        return;
      }

      // Guarda el borrador YA: si se recarga mientras la IA evalúa, no se pierde lo escrito.
      saveDraft(currentTurn.id, answer);

      setPhase("submitting");
      setError(null);
      // El servidor acepta como máximo 3600 s: al reanudar tras mucho tiempo habría error.
      const timeTaken = Math.min(
        3600,
        Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
      );

      try {
        const result = await api.submitAnswer(session.id, currentTurn.id, {
          candidate_answer: text,
          time_taken_seconds: timeTaken,
          language: lang,
        });
        clearDraft(currentTurn.id);
        setEvaluated(result.evaluated_turn);
        setNextTurn(result.next_turn);
        setUpdatedSession(result.session);
        setPhase("feedback");
      } catch (err) {
        setError(errorMessage(err));
        setPhase("answering");
      }
    },
    [phase, answer, session.id, currentTurn.id, startedAt, t, lang, errorMessage]
  );

  const handleExpire = () => {
    setTimeUp(true);
    void submit(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      submit(timeUp);
    }
  };

  const handleNext = () => {
    if (!evaluated || !updatedSession) return;
    onAnswered(evaluated, nextTurn, updatedSession);
  };

  return (
    <div className="min-h-full flex flex-col">
      {/* Top bar */}
      <header className="border-b border-zinc-800 bg-zinc-900/90 backdrop-blur sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-4">
          <button
            type="button"
            onClick={cheatBlocked || session.status === "blocked" ? onExitBlocked : onExit}
            className="text-zinc-500 hover:text-zinc-300 transition"
            title={t("exitInterview")}
          >
            <LogOut size={18} />
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium truncate">{session.candidate_name}</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400 truncate">
                {trackLabel(session.role_track)}
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-cyan-400">
                {difficultyLabel(session.difficulty)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-cyan-500 rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(
                    100,
                    (session.current_question_index / session.total_questions) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
          <div className="text-xs text-zinc-500 font-mono shrink-0">
            {t("questionOf", {
              current: session.current_question_index,
              total: session.total_questions,
            })}
          </div>
          {session.time_limit_seconds && phase === "answering" && (
            <Timer
              limitSeconds={session.time_limit_seconds}
              startedAt={startedAt}
              active={timerReady && !timeUp}
              onExpire={handleExpire}
            />
          )}
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-6 space-y-6">
        <TranslationNotice status={status} onRetry={retry} />

        {/* Question card */}
        <div
          key={currentTurn.turn_number}
          className="tie-route-in bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
              {t("questionShort", { n: currentTurn.turn_number })}
            </span>
            <span className="text-xs text-cyan-400/80 font-medium">
              {tr(currentTurn.question_topic, currentTurn.question_lang)}
            </span>
          </div>
          <MarkdownRenderer
            content={tr(currentTurn.question_text, currentTurn.question_lang)}
          />
        </div>

        {/* Answering phase */}
        {phase === "answering" && (
          <div key={`ans-${currentTurn.turn_number}`} className="tie-route-in space-y-3">
            <textarea
              ref={textareaRef}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t("answerPlaceholder")}
              rows={10}
              maxLength={8000}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-4 py-3 text-sm font-mono leading-relaxed focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 resize-y min-h-[12rem] transition"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-zinc-600">
                {answer.length}/8000 · {elapsed}s · {t("characters")}
              </span>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                {onPostpone && (
                  <button
                    type="button"
                    onClick={onPostpone}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/60 px-4 py-2.5 text-sm text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 sm:flex-none"
                  >
                    <Clock size={16} /> {t("postponeLater")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => submit(timeUp)}
                  className="flex flex-1 items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium rounded-lg px-5 py-2.5 text-sm transition sm:flex-none"
                >
                  <Send size={16} /> {t("submitAnswer")}
                </button>
              </div>
            </div>
            {error && (
              <p className="text-sm text-rose-400 flex items-center gap-1.5">
                <AlertTriangle size={14} /> {error}
              </p>
            )}
          </div>
        )}

        {/* Submitting */}
        {phase === "submitting" && (
          <div className="flex flex-col items-center gap-3 py-12 text-zinc-400">
            <Loader2 size={32} className="animate-spin text-cyan-400" />
            <p className="text-sm">{t("evaluating")}</p>
            <p className="text-xs text-zinc-600">
              Workers AI · Llama 3.3 70B · JSON Schema
            </p>
          </div>
        )}

        {/* Feedback */}
        {phase === "feedback" && evaluated && (
          <div className="tie-route-in space-y-5">
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-zinc-300">
                {t("feedback")}
              </h3>
              <div className="grid gap-3">
                <ScoreBar
                  label={t("technicalAccuracy")}
                  score={evaluated.score_technical_accuracy ?? 0}
                />
                <ScoreBar
                  label={t("depthClarity")}
                  score={evaluated.score_depth_clarity ?? 0}
                />
                <ScoreBar
                  label={t("edgeCases")}
                  score={evaluated.score_edge_cases ?? 0}
                />
              </div>
              <div className="pt-2 border-t border-zinc-800 flex items-center justify-between">
                <span className="text-sm text-zinc-400">{t("averageScore")}</span>
                <span className="text-lg font-mono font-semibold text-cyan-400">
                  {(evaluated.turn_average_score ?? 0).toFixed(1)} / 10
                </span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  {t("strengths")}
                </h4>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  {tr(evaluated.feedback_strengths, evaluated.feedback_lang)}
                </p>
              </div>
              <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-4 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  {t("gaps")}
                </h4>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  {tr(evaluated.feedback_gaps, evaluated.feedback_lang)}
                </p>
              </div>
            </div>

            {/* Ideal answer accordion */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowIdeal((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-3 text-sm text-zinc-400 hover:text-zinc-200 transition"
              >
                <span>{showIdeal ? t("hideIdeal") : t("showIdeal")}</span>
                {showIdeal ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showIdeal && evaluated.ideal_reference_answer && (
                <div className="px-4 pb-4 border-t border-zinc-800 pt-3">
                  <MarkdownRenderer
                    content={tr(
                      evaluated.ideal_reference_answer,
                      evaluated.feedback_lang
                    )}
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="w-full flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium rounded-lg px-4 py-3 transition"
            >
              {nextTurn ? (
                <>
                  {t("nextQuestion")} <ArrowRight size={18} />
                </>
              ) : (
                <>
                  {t("finishInterview")} <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>
        )}
      </main>
      {/* Anti-cheat: primera infracción */}
      {cheatWarning && (
        <div className="tie-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            className="tie-modal-in w-full max-w-sm space-y-4 rounded-2xl border border-amber-500/30 bg-zinc-900 p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                <AlertTriangle size={20} />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-zinc-100">
                  {t("cheatWarningTitle")}
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400">
                  {t("cheatWarningBody")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissCheatWarning}
              disabled={cheatReporting}
              className="w-full rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-amber-500 disabled:opacity-60"
            >
              {t("cheatWarningContinue")}
            </button>
          </div>
        </div>
      )}

      {/* Anti-cheat: bloqueo definitivo */}
      {cheatBlocked && (
        <div className="tie-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            className="tie-modal-in w-full max-w-sm space-y-4 rounded-2xl border border-rose-500/30 bg-zinc-900 p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
                <AlertTriangle size={20} />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-zinc-100">
                  {t("cheatBlockedTitle")}
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400">
                  {t("cheatBlockedBody")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitBlocked}
              className="w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-rose-500"
            >
              {t("cheatBlockedExit")}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}