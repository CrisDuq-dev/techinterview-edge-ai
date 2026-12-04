import { useState, useEffect, useMemo } from "react";
import {
  ArrowLeft,
  Download,
  Loader2,
  Trophy,
  AlertCircle,
} from "lucide-react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import { api } from "../lib/api";
import type { InterviewSession, InterviewTurn } from "../types/api";
import { ScoreBar } from "../components/ScoreBar";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import { TranslationNotice } from "../components/TranslationNotice";
import { useI18n } from "../i18n/I18nContext";
import { translations } from "../i18n/translations";
import {
  useContentTranslator,
  type TranslatableItem,
} from "../i18n/useContentTranslator";

interface Props {
  sessionId: string;
  onBack: () => void;
}

export function ResultsDashboard({ sessionId, onBack }: Props) {
  const { t, trackLabel, difficultyLabel, formatDate, errorMessage } = useI18n();


  const [session, setSession] = useState<InterviewSession | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const detail = await api.getSession(sessionId);
        if (!cancelled) {
          setSession(detail.session);
          setTurns(detail.turns);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const answeredTurns = useMemo(() => turns.filter((turn) => turn.answered_at), [turns]);

  // Contenido que se ve en pantalla (resumen, temas, feedback y respuestas ideales).
  const visibleItems = useMemo<TranslatableItem[]>(
    () => [
      { text: session?.executive_summary, from: session?.summary_lang },
      ...answeredTurns.flatMap((turn) => [
        { text: turn.question_topic, from: turn.question_lang },
        { text: turn.feedback_strengths, from: turn.feedback_lang },
        { text: turn.feedback_gaps, from: turn.feedback_lang },
        { text: turn.ideal_reference_answer, from: turn.feedback_lang },
      ]),
    ],
    [session, answeredTurns]
  );

  const { tr, ensure, status, retry } = useContentTranslator(visibleItems);

  /** La respuesta automática de "tiempo agotado" se guarda con el idioma de ese momento. */
  const displayAnswer = (answer: string | null): string => {
    if (!answer) return t("reportNoAnswer");
    const placeholders = [
      translations.es.timeExpiredNoAnswer,
      translations.en.timeExpiredNoAnswer,
    ];
    return placeholders.includes(answer) ? t("timeExpiredNoAnswer") : answer;
  };

  const getVerdict = (score: number | null): { label: string; color: string } => {
    if (score === null) {
      return { label: "—", color: "text-zinc-400" };
    }
    if (score >= 8.5) {
      return { label: t("verdictExcellent"), color: "text-emerald-400" };
    }
    if (score >= 7.0) {
      return { label: t("verdictStrong"), color: "text-cyan-400" };
    }
    if (score >= 5.5) {
      return { label: t("verdictDeveloping"), color: "text-amber-400" };
    }
    return { label: t("verdictNeedsWork"), color: "text-rose-400" };
  };

  const radarData = useMemo(() => {
    const answered = turns.filter((turn) => turn.turn_average_score !== null);
    if (answered.length === 0) return [];
    const avg = (key: keyof InterviewTurn) =>
      answered.reduce((s, turn) => s + (Number(turn[key]) || 0), 0) /
      answered.length;
    return [
      {
        dimension: t("technicalAccuracy"),
        score: Math.round(avg("score_technical_accuracy") * 10) / 10,
        fullMark: 10,
      },
      {
        dimension: t("depthClarity"),
        score: Math.round(avg("score_depth_clarity") * 10) / 10,
        fullMark: 10,
      },
      {
        dimension: t("edgeCases"),
        score: Math.round(avg("score_edge_cases") * 10) / 10,
        fullMark: 10,
      },
    ];
  }, [turns, t]);

  const downloadMarkdown = () => {
    if (!session) return;

    const lines: string[] = [
      `# ${t("reportTitle")}`,
      ``,
      `**${t("reportCandidate")}:** ${session.candidate_name}`,
      `**${t("reportRoleTrack")}:** ${trackLabel(session.role_track)}`,
      `**${t("difficulty")}:** ${difficultyLabel(session.difficulty)}`,
      `**${t("overallScore")}:** ${session.overall_score?.toFixed(1) ?? "N/A"} / 10`,
      `**${t("reportDate")}:** ${formatDate(session.created_at)}`,
      ``,
      `## ${t("executiveSummary")}`,
      ``,
      session.executive_summary
        ? tr(session.executive_summary, session.summary_lang)
        : t("reportNoSummary"),
      ``,
      `## ${t("questionBreakdown")}`,
      ``,
    ];

    for (const turn of answeredTurns) {
      lines.push(
        `### ${t("reportQuestion")} ${turn.turn_number}: ${tr(turn.question_topic, turn.question_lang)}`
      );
      lines.push(``);
      lines.push(tr(turn.question_text, turn.question_lang));
      lines.push(``);
      lines.push(`**${t("reportCandidateAnswer")}:**`);
      lines.push(``);
      lines.push(displayAnswer(turn.candidate_answer));
      lines.push(``);
      lines.push(`| ${t("dimensions")} | ${t("scoreSeries")} |`);
      lines.push(`| --- | --- |`);
      lines.push(`| ${t("technicalAccuracy")} | ${turn.score_technical_accuracy}/10 |`);
      lines.push(`| ${t("depthClarity")} | ${turn.score_depth_clarity}/10 |`);
      lines.push(`| ${t("edgeCases")} | ${turn.score_edge_cases}/10 |`);
      lines.push(
        `| **${t("averageScore")}** | **${turn.turn_average_score?.toFixed(1)}/10** |`
      );
      lines.push(``);
      lines.push(
        `**${t("strengths")}:** ${tr(turn.feedback_strengths, turn.feedback_lang)}`
      );
      lines.push(``);
      lines.push(
        `**${t("gapsShort")}:** ${tr(turn.feedback_gaps, turn.feedback_lang)}`
      );
      lines.push(``);
      lines.push(`**${t("idealAnswer")}:**`);
      lines.push(``);
      lines.push(
        turn.ideal_reference_answer
          ? tr(turn.ideal_reference_answer, turn.feedback_lang)
          : "_N/A_"
      );
      lines.push(``);
      lines.push(`---`);
      lines.push(``);
    }

    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `interview-${session.candidate_name.replace(/\s+/g, "-").toLowerCase()}-${session.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportMarkdown = async () => {
    if (!session || exporting) return;
    setExporting(true);
    try {
      // Asegura que todo el reporte (incluidas las preguntas completas) salga en el idioma activo.
      await ensure([
        ...visibleItems,
        ...answeredTurns.map((turn) => ({
          text: turn.question_text,
          from: turn.question_lang,
        })),
      ]);
    } catch {
      /* si falla la traducción se exporta el texto original */
    }
    try {
      downloadMarkdown();
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-full flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-cyan-400" />
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-full flex flex-col items-center justify-center gap-4">
        <AlertCircle size={32} className="text-rose-400" />
        <p className="text-zinc-400">{error ? errorMessage(error) : t("error")}</p>
        <button
          type="button"
          onClick={onBack}
          className="text-cyan-400 hover:underline text-sm"
        >
          {t("backToLobby")}
        </button>
      </div>
    );
  }

  const v = getVerdict(session.overall_score);
  const scorePercent = ((session.overall_score ?? 0) / 10) * 264;

  return (
    <div className="min-h-full flex flex-col">
      <header className="border-b border-zinc-800 bg-zinc-900/90 backdrop-blur sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="text-zinc-500 hover:text-zinc-300 transition"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="flex-1">
            <h1 className="text-sm font-semibold">{t("resultsTitle")}</h1>
            <p className="text-xs text-zinc-500">
              {session.candidate_name} · {trackLabel(session.role_track)}
            </p>
          </div>
          <button
            type="button"
            onClick={exportMarkdown}
            disabled={exporting}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-60 text-zinc-300 border border-zinc-700 transition"
          >
            {exporting ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}{" "}
            {exporting ? t("exporting") : t("exportMarkdown")}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 space-y-8">
        <TranslationNotice status={status} onRetry={retry} />

        {/* Score hero */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col sm:flex-row items-center gap-6">
          <div className="flex flex-col items-center">
            <div className="relative w-28 h-28 flex items-center justify-center">
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#27272a"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="url(#scoreGrad)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${scorePercent} 264`}
                />
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="text-3xl font-mono font-bold">
                {session.overall_score?.toFixed(1) ?? "—"}
              </span>
            </div>
            <span className="text-xs text-zinc-500 mt-1">/ 10.0</span>
          </div>
          <div className="flex-1 text-center sm:text-left space-y-2">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <Trophy size={18} className={v.color} />
              <span className={`font-semibold ${v.color}`}>{v.label}</span>
            </div>
            <p className="text-sm text-zinc-400">
              {difficultyLabel(session.difficulty)} ·{" "}
              {t("questionsCount", { count: session.total_questions })} ·{" "}
              {trackLabel(session.role_track)}
            </p>
          </div>
        </div>

        {/* Executive summary */}
        {session.executive_summary && (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
            <h2 className="text-sm font-semibold text-zinc-300">
              {t("executiveSummary")}
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed whitespace-pre-wrap">
              {tr(session.executive_summary, session.summary_lang)}
            </p>
          </div>
        )}

        {/* Radar chart */}
        {radarData.length > 0 && (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-zinc-300 mb-4">
              {t("dimensions")}
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#3f3f46" />
                  <PolarAngleAxis
                    dataKey="dimension"
                    tick={{ fill: "#a1a1aa", fontSize: 12 }}
                  />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 10]}
                    tick={{ fill: "#52525b", fontSize: 10 }}
                  />
                  <Radar
                    name={t("scoreSeries")}
                    dataKey="score"
                    stroke="#22d3ee"
                    fill="#22d3ee"
                    fillOpacity={0.25}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Per-question breakdown */}
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-zinc-300">
            {t("questionBreakdown")}
          </h2>
          {answeredTurns.map((turn) => (
              <details
                key={turn.id}
                className="bg-zinc-900 border border-zinc-800 rounded-xl group"
              >
                <summary className="px-4 py-3 cursor-pointer flex items-center justify-between list-none">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-mono text-zinc-500">
                      {t("questionShort", { n: turn.turn_number })}
                    </span>
                    <span className="text-sm truncate">
                      {tr(turn.question_topic, turn.question_lang)}
                    </span>
                  </div>
                  <span className="text-sm font-mono text-cyan-400 shrink-0 ml-2">
                    {turn.turn_average_score?.toFixed(1)}
                  </span>
                </summary>
                <div className="px-4 pb-4 border-t border-zinc-800 pt-3 space-y-4">
                  <div className="grid gap-2">
                    <ScoreBar
                      label={t("technicalAccuracy")}
                      score={turn.score_technical_accuracy ?? 0}
                    />
                    <ScoreBar
                      label={t("depthClarity")}
                      score={turn.score_depth_clarity ?? 0}
                    />
                    <ScoreBar
                      label={t("edgeCases")}
                      score={turn.score_edge_cases ?? 0}
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-emerald-400 mb-1">{t("strengths")}</p>
                      <p className="text-zinc-400">
                        {tr(turn.feedback_strengths, turn.feedback_lang)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-amber-400 mb-1">{t("gaps")}</p>
                      <p className="text-zinc-400">
                        {tr(turn.feedback_gaps, turn.feedback_lang)}
                      </p>
                    </div>
                  </div>
                  {turn.ideal_reference_answer && (
                    <div>
                      <p className="text-xs text-zinc-500 mb-1">{t("idealAnswer")}</p>
                      <MarkdownRenderer
                        content={tr(turn.ideal_reference_answer, turn.feedback_lang)}
                      />
                    </div>
                  )}
                </div>
              </details>
            ))}
        </div>
      </main>
    </div>
  );
}