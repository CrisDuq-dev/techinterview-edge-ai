import { useState, useEffect, useCallback } from "react";
import {
  Play,
  Trash2,
  RotateCcw,
  FileBarChart,
  Loader2,
  User,
  Clock,
  Infinity as InfinityIcon,
  Lock,
  ChevronDown,
  ShieldAlert,
  ListChecks,
} from "lucide-react";
import { api } from "../lib/api";
import type {
  InterviewSession,
  InterviewTurn,
  RoleTrack,
  Difficulty,
  InviteConfig,
} from "../types/api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Select } from "../components/Select";
import { useI18n } from "../i18n/I18nContext";
import { filterPersonNameInput, isValidPersonName, NAME_MAX_LENGTH } from "../lib/nameRules";

const ROLE_TRACKS: RoleTrack[] = [
  "Backend Node.js",
  "SQL & Bases de Datos",
  "Frontend React",
  "Arquitectura Cloud & Edge",
  "Python & Data Engineering",
  "QA & Pruebas de Software",
];

const DIFFICULTIES: Difficulty[] = ["Junior", "Mid", "Senior"];
const QUESTION_COUNTS = [3, 5, 7] as const;

interface Props {
  onStart: (session: InterviewSession, turn: InterviewTurn) => void;
  onResume: (session: InterviewSession, turns: InterviewTurn[]) => void;
  onViewResults: (sessionId: string) => void;
  /** true = candidato llegó por enlace del entrevistador (UI limpia). */
  inviteMode?: boolean;
  inviteToken?: string | null;
  inviteConfig?: InviteConfig | null;
  /** Sesión que acaba de marcarse como descartada al salir. */
  lastAbandonedId?: string | null;
  /** Ir al panel principal (sale del modo invite). */
  onGoMainPanel?: () => void;
}

export function SetupScreen({
  onStart,
  onResume,
  onViewResults,
  inviteMode = false,
  inviteToken = null,
  inviteConfig = null,
  lastAbandonedId = null,
  onGoMainPanel,
}: Props) {
  const { t, lang, trackLabel, difficultyLabel, formatDate, errorMessage } =
    useI18n();

  const [name, setName] = useState("");
  const [role, setRole] = useState<RoleTrack>("Backend Node.js");
  const [difficulty, setDifficulty] = useState<Difficulty>("Mid");
  const [questions, setQuestions] = useState<3 | 5 | 7>(5);
  const [timeLimit, setTimeLimit] = useState<180 | 300 | null>(null);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(!inviteMode);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<InterviewSession | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  // En modo invite los valores vienen fijados por el entrevistador.
  useEffect(() => {
    if (inviteMode && inviteConfig) {
      setRole(inviteConfig.role_track);
      setDifficulty(inviteConfig.difficulty);
      setQuestions(inviteConfig.total_questions);
      setTimeLimit(inviteConfig.time_limit_seconds);
    }
  }, [inviteMode, inviteConfig]);

  const TIME_OPTIONS = [
    { label: t("noLimit"), value: null, icon: <InfinityIcon size={15} /> },
    { label: t("threeMin"), value: 180, icon: <Clock size={15} /> },
    { label: t("fiveMin"), value: 300, icon: <Clock size={15} /> },
  ] as { label: string; value: 180 | 300 | null; icon: React.ReactNode }[];

  const loadSessions = useCallback(async () => {
    if (inviteMode) return;
    setListLoading(true);
    try {
      const data = await api.listSessions();
      setSessions(data);
    } catch {
      /* silent on first load */
    } finally {
      setListLoading(false);
    }
  }, [inviteMode]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleStart = async () => {
    if (!isValidPersonName(name)) {
      setError(t("candidateNameInvalid"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = {
        candidate_name: name.trim(),
        role_track: role,
        difficulty,
        total_questions: questions,
        time_limit_seconds: timeLimit,
        language: lang,
        ...(inviteMode && inviteToken ? { invite_token: inviteToken } : {}),
      };
      const result = await api.createSession(payload);
      onStart(result.session, result.current_turn);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResume = async (session: InterviewSession) => {
    setLoading(true);
    setError(null);
    try {
      const detail = await api.getSession(session.id);
      onResume(detail.session, detail.turns);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api.deleteSession(pendingDelete.id);
      setSessions((prev) => prev.filter((s) => s.id !== pendingDelete.id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const timeLabel =
    timeLimit === 180
      ? t("threeMin")
      : timeLimit === 300
        ? t("fiveMin")
        : t("noLimit");

  // ─── Vista limpia para candidato por enlace ───
  if (inviteMode && inviteConfig) {
    return (
      <div className="min-h-full flex flex-col">
        <main className="flex-1 max-w-lg mx-auto w-full px-4 py-10">
          <div className="space-y-6">
            <div className="text-center space-y-1">
              <h2 className="text-xl font-semibold">{t("inviteWelcomeTitle")}</h2>
              <p className="text-sm text-zinc-500">{t("inviteWelcomeBody")}</p>
            </div>

            {/* Resumen de la prueba (solo lectura) */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-cyan-400/90">
                <Lock size={13} />
                {t("inviteTestConfigured")}
              </div>

              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-zinc-500 text-xs mb-0.5">{t("stackRoleTrack")}</dt>
                  <dd className="text-zinc-100 font-medium">
                    {trackLabel(inviteConfig.role_track)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 text-xs mb-0.5">{t("difficulty")}</dt>
                  <dd className="text-zinc-100 font-medium">
                    {difficultyLabel(inviteConfig.difficulty)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 text-xs mb-0.5">{t("questions")}</dt>
                  <dd className="text-zinc-100 font-medium">
                    {inviteConfig.total_questions}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 text-xs mb-0.5">{t("timeMode")}</dt>
                  <dd className="text-zinc-100 font-medium">{timeLabel}</dd>
                </div>
              </dl>
            </div>

            {/* Reglas e indicaciones (desplegable) */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden">
              <button
                type="button"
                onClick={() => setRulesOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-zinc-800/40"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-zinc-200">
                  <ListChecks size={16} className="text-cyan-400" />
                  {t("inviteRulesTitle")}
                </span>
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-zinc-500 transition-transform ${rulesOpen ? "rotate-180" : ""}`}
                />
              </button>
              {rulesOpen && (
                <div className="border-t border-zinc-800 px-5 py-4 space-y-3">
                  <ul className="space-y-2.5 text-sm text-zinc-400 leading-relaxed">
                    <li className="flex gap-2">
                      <Clock size={15} className="mt-0.5 shrink-0 text-amber-400" />
                      <span>{t("inviteRulesExpiry")}</span>
                    </li>
                    <li className="flex gap-2">
                      <ShieldAlert size={15} className="mt-0.5 shrink-0 text-rose-400" />
                      <span>{t("inviteRulesAnticheat")}</span>
                    </li>
                    <li className="flex gap-2">
                      <Lock size={15} className="mt-0.5 shrink-0 text-cyan-400" />
                      <span>{t("inviteRulesConfig")}</span>
                    </li>
                    <li className="flex gap-2">
                      <User size={15} className="mt-0.5 shrink-0 text-zinc-500" />
                      <span>{t("inviteRulesHonesty")}</span>
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* Solo nombre */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm text-zinc-400 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <User size={14} /> {t("candidateName")}
                  </span>
                  <span className="tabular-nums text-xs text-zinc-500">
                    {name.length}/{NAME_MAX_LENGTH}
                  </span>
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(filterPersonNameInput(e.target.value))}
                  placeholder={t("candidatePlaceholder")}
                  maxLength={NAME_MAX_LENGTH}
                  autoFocus
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition"
                />
              </label>

              {error && (
                <p className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleStart}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg px-4 py-3 transition"
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Play size={18} />
                )}
                {loading ? t("starting") : t("startInterview")}
              </button>

              {lastAbandonedId && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-3 space-y-2">
                  <p className="text-sm text-amber-200">{t("inviteAbandonedNotice")}</p>
                  <button
                    type="button"
                    onClick={() => onViewResults(lastAbandonedId)}
                    className="w-full text-sm font-medium text-amber-100 underline-offset-2 hover:underline"
                  >
                    {t("inviteViewDiscarded")}
                  </button>
                </div>
              )}

              {/* Solo tras salir/descartar: no en la primera visita del enlace */}
              {onGoMainPanel && lastAbandonedId && (
                <button
                  type="button"
                  onClick={onGoMainPanel}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100"
                >
                  {t("inviteGoMainPanel")}
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ─── Vista normal (práctica / sin invite) ───
  return (
    <div className="min-h-full flex flex-col">
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 pt-8 pb-28 grid lg:grid-cols-5 gap-8">
        {/* Setup form */}
        <section className="lg:col-span-3 space-y-6">
          <div>
            <h2 className="text-xl font-semibold mb-1">{t("newInterview")}</h2>
            <p className="text-sm text-zinc-500">{t("configureInterview")}</p>
          </div>

          <div className="space-y-4 bg-zinc-900 border border-zinc-800 rounded-xl p-5">
            {/* Name */}
            <label className="block space-y-1.5">
              <span className="text-sm text-zinc-400 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <User size={14} /> {t("candidateName")}
                </span>
                <span className="tabular-nums text-xs text-zinc-500">
                  {name.length}/{NAME_MAX_LENGTH}
                </span>
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(filterPersonNameInput(e.target.value))}
                placeholder={t("candidatePlaceholder")}
                maxLength={NAME_MAX_LENGTH}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 transition"
              />
            </label>

            {/* Role track */}
            <fieldset className="space-y-1.5">
              <legend className="text-sm text-zinc-400">{t("stackRoleTrack")}</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ROLE_TRACKS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`text-left text-sm px-3 py-2 rounded-lg border transition ${
                      role === r
                        ? "bg-cyan-500/15 border-cyan-500/50 text-cyan-300"
                        : "bg-zinc-950 border-zinc-700 text-zinc-400 hover:border-zinc-500"
                    }`}
                  >
                    {trackLabel(r)}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Difficulty */}
            <fieldset className="space-y-1.5">
              <legend className="text-sm text-zinc-400">{t("difficulty")}</legend>
              <div className="flex gap-2">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`flex-1 text-sm px-3 py-2 rounded-lg border transition ${
                      difficulty === d
                        ? "bg-cyan-500/15 border-cyan-500/50 text-cyan-300"
                        : "bg-zinc-950 border-zinc-700 text-zinc-400 hover:border-zinc-500"
                    }`}
                  >
                    {difficultyLabel(d)}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Questions + Time */}
            <div className="grid grid-cols-2 gap-4">
              <fieldset className="space-y-1.5">
                <legend className="text-sm text-zinc-400">{t("questions")}</legend>
                <div className="flex gap-2">
                  {QUESTION_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setQuestions(n)}
                      className={`flex-1 text-sm px-3 py-2 rounded-lg border transition ${
                        questions === n
                          ? "bg-cyan-500/15 border-cyan-500/50 text-cyan-300"
                          : "bg-zinc-950 border-zinc-700 text-zinc-400 hover:border-zinc-500"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="space-y-1.5">
                <legend className="text-sm text-zinc-400">{t("timeMode")}</legend>
                <Select
                  ariaLabel={t("timeMode")}
                  value={timeLimit}
                  options={TIME_OPTIONS}
                  onChange={setTimeLimit}
                />
              </fieldset>
            </div>

            {error && (
              <p className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleStart}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg px-4 py-3 transition"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Play size={18} />
              )}
              {loading ? t("starting") : t("startInterview")}
            </button>
          </div>
        </section>

        {/* History */}
        <section className="lg:col-span-2 space-y-4">
          <h2 className="text-lg font-semibold">{t("history")}</h2>
          {listLoading ? (
            <div className="flex items-center gap-2 text-zinc-500 text-sm">
              <Loader2 size={16} className="animate-spin" /> {t("loading")}
            </div>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-zinc-600">{t("noHistory")}</p>
          ) : (
            <ul className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{s.candidate_name}</p>
                      <p className="text-xs text-zinc-500 truncate">
                        {trackLabel(s.role_track)} · {difficultyLabel(s.difficulty)}
                      </p>
                      <p className="text-[11px] text-zinc-600 mt-0.5">
                        {formatDate(s.created_at)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded ${
                        s.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : s.status === "abandoned"
                            ? "bg-amber-500/15 text-amber-300"
                            : s.status === "blocked"
                              ? "bg-zinc-700/50 text-zinc-400"
                              : "bg-cyan-500/15 text-cyan-400"
                      }`}
                    >
                      {s.status === "completed"
                        ? t("completed")
                        : s.status === "abandoned"
                          ? t("controlStatusAbandoned")
                          : s.status === "blocked"
                            ? t("controlStatusBlocked")
                            : t("inProgress")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {s.status === "in_progress" && (
                      <button
                        type="button"
                        onClick={() => handleResume(s)}
                        className="flex-1 flex items-center justify-center gap-1 text-xs px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition"
                      >
                        <RotateCcw size={12} /> {t("resume")}
                      </button>
                    )}
                    {(s.status === "completed" || s.status === "abandoned") && (
                      <button
                        type="button"
                        onClick={() => onViewResults(s.id)}
                        className="flex-1 flex items-center justify-center gap-1 text-xs px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition"
                      >
                        <FileBarChart size={12} /> {t("report")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDelete(s)}
                      className="ml-auto p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                      title={t("delete")}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t("confirmDeleteTitle")}
        message={t("confirmDeleteMessage").replace(
          "{name}",
          pendingDelete?.candidate_name ?? ""
        )}
        confirmLabel={deleting ? t("deleting") : t("delete")}
        cancelLabel={t("cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
        loading={deleting}
      />
    </div>
  );
}
