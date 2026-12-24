import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  LogOut,
  ShieldCheck,
  Users,
  Link2,
  Copy,
  Check,
  RefreshCw,
  Download,
  MoreVertical,
  Trash2,
  Loader2,
  AlertTriangle,
  FileText,
  Settings2,
  Save,
  ChevronDown,
  Search
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { Avatar } from "../components/Avatar";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { TranslationNotice } from "../components/TranslationNotice";
import { useI18n } from "../i18n/I18nContext";
import { useContentTranslator, type TranslatableItem } from "../i18n/useContentTranslator";
import { api } from "../lib/api";
import { filterLettersOnlyInput, NAME_MAX_LENGTH } from "../lib/nameRules";
import type {
  InterviewSession,
  InviteInfo,
  RoleTrack,
  Difficulty,
} from "../types/api";

interface Props {
  onSecurity: () => void;
  onSignOut: () => void;
}

type ParticipantStatus = "passed" | "mid" | "failed" | "in_progress" | "blocked" | "abandoned";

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

function resolveStatus(session: InterviewSession): ParticipantStatus {
  if (session.status === "blocked") return "blocked";
  if (session.status === "abandoned") return "abandoned";
  if (session.status === "in_progress") return "in_progress";
  const score = session.overall_score;
  if (score === null) return "in_progress";
  if (score >= 7) return "passed";
  if (score >= 5) return "mid";
  return "failed";
}

const STATUS_STYLES: Record<
  ParticipantStatus,
  { bg: string; text: string; border: string }
> = {
  passed: { bg: "bg-emerald-500/10", text: "text-emerald-300", border: "border-emerald-500/30" },
  mid: { bg: "bg-amber-500/10", text: "text-amber-300", border: "border-amber-500/30" },
  failed: { bg: "bg-rose-500/10", text: "text-rose-300", border: "border-rose-500/30" },
  in_progress: { bg: "bg-sky-500/10", text: "text-sky-300", border: "border-sky-500/30" },
  blocked: { bg: "bg-zinc-500/10", text: "text-zinc-400", border: "border-zinc-500/30" },
  abandoned: { bg: "bg-amber-500/10", text: "text-amber-300", border: "border-amber-500/30" },
};

export function ControlCenter({ onSecurity, onSignOut }: Props) {
  const { user } = useAuth();
  const { t, lang, trackLabel, difficultyLabel, formatDate, errorMessage } = useI18n();

  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [inviteLoading, setInviteLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSaved, setConfigSaved] = useState(false);
  /** Panel de configuración plegado/desplegado. Se abre solo si aún no hay config. */
  const [configOpen, setConfigOpen] = useState(false);

  // Form de configuración
  const [role, setRole] = useState<RoleTrack>("Backend Node.js");
  const [difficulty, setDifficulty] = useState<Difficulty>("Mid");
  const [questions, setQuestions] = useState<3 | 5 | 7>(5);
  const [timeLimit, setTimeLimit] = useState<180 | 300 | null>(180);

  const [participants, setParticipants] = useState<InterviewSession[]>([]);
  const [nameQuery, setNameQuery] = useState("");
  const filteredParticipants = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter((s) =>
      (s.candidate_name ?? "").toLowerCase().includes(q)
    );
  }, [participants, nameQuery]);

  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<InterviewSession | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [summarySession, setSummarySession] = useState<InterviewSession | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // La opinión de la IA se traduce al idioma activo de la interfaz (ES ⇄ EN)
  const summaryItems = useMemo<TranslatableItem[]>(
    () => [{ text: summarySession?.executive_summary, from: summarySession?.summary_lang }],
    [summarySession]
  );
  const { tr, ensure, status: trStatus, retry: trRetry } = useContentTranslator(summaryItems);

  if (!user) return null;

  const memberSince = new Date(user.created_at.replace(" ", "T") + "Z").toLocaleDateString(
    lang === "es" ? "es-CO" : "en-US",
    { day: "numeric", month: "long", year: "numeric" }
  );

  const inviteUrl = invite ? `${window.location.origin}${invite.path}` : "";
  const hasConfig = invite?.config !== null && invite?.config !== undefined;

  const loadInvite = useCallback(async () => {
    setInviteLoading(true);
    try {
      const data = await api.getInvite();
      setInvite(data);
      if (data.config) {
        setRole(data.config.role_track);
        setDifficulty(data.config.difficulty);
        setQuestions(data.config.total_questions);
        setTimeLimit(data.config.time_limit_seconds);
        setConfigOpen(false);
      } else {
        setConfigOpen(true);
      }
    } catch {
      /* silent */
    } finally {
      setInviteLoading(false);
    }
  }, []);

  const loadParticipants = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const data = await api.listParticipants();
      setParticipants(data);
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setListLoading(false);
    }
  }, [errorMessage]);

  useEffect(() => {
    loadInvite();
    loadParticipants();
  }, [loadInvite, loadParticipants]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [openMenuId]);

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setConfigSaved(false);
    try {
      const data = await api.saveInviteConfig({
        role_track: role,
        difficulty,
        total_questions: questions,
        time_limit_seconds: timeLimit,
      });
      setInvite(data);
      setConfigSaved(true);
      setTimeout(() => setConfigSaved(false), 2500);
    } catch {
      /* ignore */
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCopy = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement("input");
      input.value = inviteUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const data = await api.regenerateInvite();
      setInvite(data);
    } catch {
      /* ignore */
    } finally {
      setRegenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api.deleteSession(pendingDelete.id);
      setParticipants((prev) => prev.filter((s) => s.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch {
      /* ignore */
    } finally {
      setDeleting(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadParticipants();
    } finally {
      setRefreshing(false);
    }
  };

  const statusLabel = (s: InterviewSession) => {
    const st = resolveStatus(s);
    const map: Record<ParticipantStatus, string> = {
      passed: t("controlStatusPassed"),
      mid: t("controlStatusMid"),
      failed: t("controlStatusFailed"),
      in_progress: t("controlStatusInProgress"),
      blocked: t("controlStatusBlocked"),
      abandoned: t("controlStatusAbandoned"),
    };
    return map[st];
  };

  /** Traduce las opiniones de todos los participantes al idioma activo antes de exportar. */
  const translateAllOpinions = async () => {
    const items: TranslatableItem[] = participants.map((s) => ({
      text: s.executive_summary,
      from: s.summary_lang,
    }));
    const BATCH = 15;
    for (let i = 0; i < items.length; i += BATCH) {
      try {
        await ensure(items.slice(i, i + BATCH));
      } catch {
        /* si falla un lote, esas opiniones se exportan en su idioma original */
      }
    }
  };

  const handleDownloadExcel = async () => {
    if (participants.length === 0) return;
    setExporting(true);
    try {
      await translateAllOpinions();
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = "TechInterview Edge AI";
      wb.created = new Date();

      // ── Paleta oscura ────────────────────────────────────────────────
      const BG = "FF09090B"; // fondo general
      const ROW_A = "FF18181B"; // fila par
      const ROW_B = "FF111113"; // fila impar
      const LINE = "FF27272A"; // bordes finos
      const CYAN = "FF06B6D4";
      const TEXT = "FFE4E4E7";
      const MUTED = "FFA1A1AA";
      const solid = (argb: string) =>
        ({ type: "pattern", pattern: "solid", fgColor: { argb } }) as const;
      const FIRST = 2; // columna B (la A es un margen)
      const LAST = 9; // columna I
      const COLS = LAST - FIRST + 1;

      const ws = wb.addWorksheet("Participantes", {
        properties: { defaultRowHeight: 22, tabColor: { argb: CYAN } },
        views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
        pageSetup: {
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        },
      });

      // Fondo oscuro en todas las columnas (también las vacías y todas las filas)
      for (let c = 1; c <= 30; c++) {
        ws.getColumn(c).style = { fill: solid(BG), font: { name: "Calibri", color: { argb: TEXT } } };
      }
      const widths = [3, 24, 30, 13, 13, 14, 16, 21, 72];
      widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));

      // ── Encabezado (título centrado) ─────────────────────────────────
      ws.mergeCells(1, FIRST, 1, LAST);
      const title = ws.getCell(1, FIRST);
      title.value = "⚡ TechInterview Edge AI — Reporte de participantes";
      title.font = { name: "Calibri", size: 20, bold: true, color: { argb: CYAN } };
      title.alignment = { vertical: "middle", horizontal: "center" };
      ws.getRow(1).height = 42;

      ws.mergeCells(2, FIRST, 2, LAST);
      const sub = ws.getCell(2, FIRST);
      sub.value = `${user?.display_name ?? ""} · ${user?.company ?? ""} · ${new Date().toLocaleString(lang === "es" ? "es-CO" : "en-US")}`;
      sub.font = { name: "Calibri", size: 10, color: { argb: MUTED } };
      sub.alignment = { vertical: "middle", horizontal: "center" };
      ws.getRow(2).height = 20;

      // Línea de acento cian
      for (let c = FIRST; c <= LAST; c++) ws.getCell(3, c).fill = solid(CYAN);
      ws.getRow(3).height = 3;
      ws.getRow(4).height = 12;

      // ── Encabezados de columnas ──────────────────────────────────────
      const headers = [
        t("controlCsvName"),
        t("controlCsvTrack"),
        t("controlCsvDifficulty"),
        t("controlCsvQuestions"),
        t("controlCsvScore"),
        t("controlCsvStatus"),
        t("controlCsvDate"),
        t("controlAiOpinion"),
      ];
      const headerRow = ws.getRow(5);
      headers.forEach((h, i) => {
        const cell = headerRow.getCell(FIRST + i);
        cell.value = h;
        cell.font = { name: "Calibri", bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
        cell.fill = solid("FF0E7490");
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        cell.border = {
          top: { style: "thin", color: { argb: CYAN } },
          left: { style: "thin", color: { argb: CYAN } },
          bottom: { style: "thin", color: { argb: CYAN } },
          right: { style: "thin", color: { argb: CYAN } },
        };
      });
      headerRow.height = 28;

      // ── Filas de datos (todo centrado) ───────────────────────────────
      const OPINION_COL = COLS - 1; // índice de la columna de opinión (0-based)
      const statusColors: Record<ParticipantStatus, string> = {
        passed: "FF34D399",
        mid: "FFFBBF24",
        failed: "FFFB7185",
        in_progress: "FF38BDF8",
        blocked: "FFA1A1AA",
        abandoned: "FFFBBF24",
      };

      participants.forEach((s, idx) => {
        const row = ws.getRow(6 + idx);
        const opinion = tr(s.executive_summary, s.summary_lang).replace(/\s*\n\s*/g, " ").trim();
        const values: (string | number)[] = [
          s.candidate_name,
          trackLabel(s.role_track),
          difficultyLabel(s.difficulty),
          s.total_questions,
          s.overall_score !== null ? Number(s.overall_score.toFixed(1)) : "—",
          statusLabel(s),
          formatDate(s.created_at),
          opinion,
        ];
        const bg = solid(idx % 2 === 0 ? ROW_A : ROW_B);

        values.forEach((v, i) => {
          const cell = row.getCell(FIRST + i);
          cell.value = v;
          const isOpinion = i === OPINION_COL;
          cell.font = {
            name: "Calibri",
            size: isOpinion ? 8 : 10,
            color: { argb: isOpinion ? MUTED : TEXT },
          };
          // La opinión va en una sola línea (filas delgadas); el texto completo se ve al
          // seleccionar la celda (mensaje emergente y barra de fórmulas).
          // Opinión larga: alineada a la izquierda para que se lea desde el inicio (centrada
          // se cortaría por ambos lados). Opinión corta: centrada como el resto.
          const longOpinion = isOpinion && opinion.length > 105;
          cell.alignment = {
            vertical: "middle",
            horizontal: longOpinion ? "left" : "center",
            indent: longOpinion ? 1 : 0,
            wrapText: !isOpinion,
          };
          cell.fill = bg;
          cell.border = {
            top: { style: "thin", color: { argb: LINE } },
            left: { style: "thin", color: { argb: LINE } },
            bottom: { style: "thin", color: { argb: LINE } },
            right: { style: "thin", color: { argb: LINE } },
          };

          if (i === 0) cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };

          // Calificación con color
          if (i === 4 && typeof v === "number") {
            const color = v >= 7 ? "FF34D399" : v >= 5 ? "FFFBBF24" : "FFFB7185";
            cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: color } };
          }
          // Estado con color
          if (i === 5) {
            cell.font = {
              name: "Calibri",
              size: 10,
              bold: true,
              color: { argb: statusColors[resolveStatus(s)] },
            };
          }
        });

        row.height = 24;

        // Celda "tope" a la derecha: evita que el texto largo se desborde fuera de la tabla.
        const stopper = row.getCell(LAST + 1);
        stopper.value = " ";
        stopper.fill = solid(BG);

        // Al seleccionar la celda de la opinión, Excel muestra el texto en un cuadro emergente
        // (límite de Excel: 255 caracteres; el texto completo siempre está en la barra de fórmulas).
        if (opinion) {
          const opCell = row.getCell(FIRST + OPINION_COL);
          const prompt = opinion.length > 250 ? opinion.slice(0, 249).trimEnd() + "…" : opinion;
          opCell.dataValidation = {
            type: "custom",
            allowBlank: true,
            formulae: ["TRUE"],
            showInputMessage: true,
            promptTitle: String(t("controlAiOpinion")).slice(0, 32),
            prompt,
          };
        }
      });

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `TechInterview-participantes-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      // Fallback CSV si exceljs no está
      const headers = [
        t("controlCsvName"),
        t("controlCsvTrack"),
        t("controlCsvDifficulty"),
        t("controlCsvQuestions"),
        t("controlCsvScore"),
        t("controlCsvStatus"),
        t("controlCsvDate"),
        t("controlAiOpinion"),
      ];
      const rows = participants.map((s) => [
        s.candidate_name,
        trackLabel(s.role_track),
        difficultyLabel(s.difficulty),
        String(s.total_questions),
        s.overall_score !== null ? s.overall_score.toFixed(1) : "—",
        statusLabel(s),
        formatDate(s.created_at),
        tr(s.executive_summary, s.summary_lang).replace(/\n/g, " "),
      ]);
      // El apóstrofo evita que Excel ejecute como fórmula un texto escrito por un participante.
      const escape = (v: string) =>
        `"${v.replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;
      const csv = [headers, ...rows].map((row) => row.map(escape).join(",")).join("\n");
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `participantes-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const chip = (active: boolean) =>
    `rounded-lg border px-3 py-1.5 text-sm transition ${
      active
        ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
        : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
    }`;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 pt-8 pb-28 sm:px-6">
      <h2 className="sr-only">{t("controlTitle")}</h2>

      {/* Datos del entrevistador */}
      <section className="flex flex-col gap-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4 sm:gap-5">
          <Avatar name={user.display_name} size={72} />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-xl font-semibold text-zinc-100">{user.display_name}</p>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-xs text-cyan-300">
                {t("roleInterviewer")}
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-sm text-zinc-400">
              <Building2 size={14} className="shrink-0 text-cyan-400" />
              <span className="truncate">{user.company}</span>
            </p>
            <p className="truncate text-xs text-zinc-500">@{user.username}</p>
            <p className="text-xs text-zinc-500">{t("accountMemberSince", { date: memberSince })}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
          <button type="button" onClick={onSecurity} className="flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm text-zinc-200 transition hover:bg-zinc-700">
            <ShieldCheck size={15} className="text-cyan-400" />
            {t("menuSecurity")}
          </button>
          <button type="button" onClick={onSignOut} className="flex items-center justify-center gap-2 rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-400 transition hover:border-rose-500/50 hover:text-rose-300">
            <LogOut size={15} />
            {t("menuSignOut")}
          </button>
        </div>
      </section>

      {/* Configurar prueba + enlace */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 sm:p-6">
        <button
          type="button"
          onClick={() => setConfigOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2">
            <Settings2 size={16} className="text-cyan-400" />
            <h3 className="text-sm font-semibold text-zinc-200">{t("controlConfigTitle")}</h3>
            {hasConfig && !configOpen && (
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300">
                {trackLabel(role)} · {difficultyLabel(difficulty)} · {questions} ·{" "}
                {timeLimit === null
                  ? t("noLimit")
                  : timeLimit === 180
                    ? t("threeMin")
                    : t("fiveMin")}
              </span>
            )}
          </div>
          <ChevronDown
            size={18}
            className={`shrink-0 text-zinc-500 transition-transform ${configOpen ? "rotate-180" : ""}`}
          />
        </button>

        {inviteLoading ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-zinc-500">
            <Loader2 size={16} className="animate-spin text-cyan-400" />
            {t("loading")}
          </div>
        ) : (
          <>
        {configOpen && (
          <div className="mt-4 space-y-5 border-t border-zinc-800 pt-5">
            <p className="text-sm text-zinc-500">{t("controlConfigHint")}</p>
            {/* Role track */}
            <div>
              <p className="mb-2 text-xs font-medium text-zinc-400">{t("stackRoleTrack")}</p>
              <div className="flex flex-wrap gap-2">
                {ROLE_TRACKS.map((r) => (
                  <button key={r} type="button" onClick={() => setRole(r)} className={chip(role === r)}>
                    {trackLabel(r)}
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty */}
            <div>
              <p className="mb-2 text-xs font-medium text-zinc-400">{t("difficulty")}</p>
              <div className="flex flex-wrap gap-2">
                {DIFFICULTIES.map((d) => (
                  <button key={d} type="button" onClick={() => setDifficulty(d)} className={chip(difficulty === d)}>
                    {difficultyLabel(d)}
                  </button>
                ))}
              </div>
            </div>

            {/* Questions + Time */}
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="mb-2 text-xs font-medium text-zinc-400">{t("questions")}</p>
                <div className="flex gap-2">
                  {QUESTION_COUNTS.map((n) => (
                    <button key={n} type="button" onClick={() => setQuestions(n)} className={chip(questions === n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-zinc-400">{t("timeMode")}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setTimeLimit(null)} className={chip(timeLimit === null)}>
                    {t("noLimit")}
                  </button>
                  <button type="button" onClick={() => setTimeLimit(180)} className={chip(timeLimit === 180)}>
                    {t("threeMin")}
                  </button>
                  <button type="button" onClick={() => setTimeLimit(300)} className={chip(timeLimit === 300)}>
                    {t("fiveMin")}
                  </button>
                </div>
              </div>
            </div>

            {/* Save config */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={savingConfig}
                className="flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500 disabled:opacity-50"
              >
                {savingConfig ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                {t("controlSaveConfig")}
              </button>
              {configSaved && (
                <span className="flex items-center gap-1.5 text-sm text-emerald-400">
                  <Check size={15} />
                  {t("controlConfigSaved")}
                </span>
              )}
              {hasConfig && !configSaved && (
                <span className="text-xs text-zinc-500">{t("controlConfigActive")}</span>
              )}
            </div>

          </div>
        )}

            {/* Link — siempre visible */}
            <div className={`${configOpen ? "border-t border-zinc-800 pt-5 mt-5" : "mt-5"}`}>
              <div className="mb-3 flex items-center gap-2">
                <Link2 size={15} className="text-cyan-400" />
                <p className="text-sm font-medium text-zinc-300">{t("controlShareLink")}</p>
              </div>
              {!hasConfig ? (
                <p className="text-sm text-amber-400/90">{t("controlConfigRequired")}</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5">
                      <code className="min-w-0 flex-1 truncate text-sm text-cyan-300">{inviteUrl}</code>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={handleCopy}
                        disabled={!!invite?.is_expired}
                        className="flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500 disabled:opacity-50"
                      >
                        {copied ? (
                          <>
                            <Check size={15} />
                            {t("controlCopied")}
                          </>
                        ) : (
                          <>
                            <Copy size={15} />
                            {t("controlCopy")}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleRegenerate}
                        disabled={regenerating}
                        title={t("controlRegenerate")}
                        className="flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2.5 text-sm text-zinc-400 transition hover:border-zinc-500 hover:text-zinc-200 disabled:opacity-50"
                      >
                        <RefreshCw size={15} className={regenerating ? "animate-spin" : ""} />
                        <span className="hidden sm:inline">{t("controlRegenerate")}</span>
                      </button>
                    </div>
                  </div>
                  {invite?.is_expired ? (
                    <p className="text-xs text-rose-400">{t("controlLinkExpired")}</p>
                  ) : invite?.expires_at ? (
                    <p className="text-xs text-zinc-500">
                      {t("controlLinkExpiresIn").replace(
                        "{minutes}",
                        String(
                          Math.max(
                            0,
                            Math.ceil(
                              (Date.parse(invite.expires_at.replace(" ", "T") + "Z") -
                                Date.now()) /
                                60000
                            )
                          )
                        )
                      )}
                      {" · "}
                      {t("controlLinkValidUntil").replace(
                        "{time}",
                        new Date(invite.expires_at.replace(" ", "T") + "Z").toLocaleTimeString(
                          undefined,
                          { hour: "2-digit", minute: "2-digit" }
                        )
                      )}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Participantes */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users size={16} className="text-cyan-400" />
            <h3 className="text-sm font-semibold text-zinc-200">{t("controlParticipants")}</h3>
            {participants.length > 0 && (
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">{participants.length}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={nameQuery}
                onChange={(e) => setNameQuery(filterLettersOnlyInput(e.target.value))}
                placeholder={t("controlSearchPlaceholder")}
                maxLength={NAME_MAX_LENGTH}
                className="w-40 rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 pl-8 pr-2 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none transition focus:border-cyan-500/50 sm:w-48"
                aria-label={t("controlSearchPlaceholder")}
              />
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={listLoading || refreshing}
              title={t("controlRefresh")}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-50"
            >
              <RefreshCw size={14} className={refreshing || listLoading ? "animate-spin" : ""} />
              {t("controlRefresh")}
            </button>
            {participants.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={exporting}
                className="flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-50"
              >
                {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {t("controlDownload")}
              </button>
            )}
          </div>
        </div>

        {listLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 size={18} className="animate-spin text-cyan-400" />
            {t("loading")}
          </div>
        ) : listError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <AlertTriangle size={22} className="text-rose-400" />
            <p className="text-sm text-rose-300">{listError}</p>
            <button type="button" onClick={loadParticipants} className="text-sm text-cyan-400 hover:underline">{t("retry")}</button>
          </div>
        ) : participants.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800 text-zinc-500">
              <Users size={22} />
            </div>
            <p className="text-sm font-medium text-zinc-300">{t("controlEmptyTitle")}</p>
            <p className="max-w-sm text-sm text-zinc-500">{t("controlEmptyBody")}</p>
          </div>
        ) : filteredParticipants.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500">{t("controlSearchEmpty")}</div>
        ) : (
          <div className="max-h-[15.5rem] overflow-y-auto rounded-b-2xl sm:max-h-[16.5rem]">
            <ul className="divide-y divide-zinc-800">
              {filteredParticipants.map((session) => {
                const status = resolveStatus(session);
                const styles = STATUS_STYLES[status];
                const statusKey = {
                  passed: "controlStatusPassed",
                  mid: "controlStatusMid",
                  failed: "controlStatusFailed",
                  in_progress: "controlStatusInProgress",
                  blocked: "controlStatusBlocked",
                  abandoned: "controlStatusAbandoned",
                }[status] as "controlStatusPassed" | "controlStatusMid" | "controlStatusFailed" | "controlStatusInProgress" | "controlStatusBlocked" | "controlStatusAbandoned";

                return (
                  <li key={session.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium text-zinc-100">{session.candidate_name}</p>
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles.bg} ${styles.text} ${styles.border}`}>
                          {t(statusKey)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500">
                        {trackLabel(session.role_track)} · {difficultyLabel(session.difficulty)} · {session.total_questions} {t("controlQuestions")}
                      </p>
                      <p className="text-xs text-zinc-600">{formatDate(session.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-lg font-semibold tabular-nums text-zinc-100">
                          {session.overall_score !== null ? session.overall_score.toFixed(1) : "—"}
                        </p>
                        <p className="text-[11px] text-zinc-500">{t("controlScore")}</p>
                      </div>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(openMenuId === session.id ? null : session.id);
                          }}
                          className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-300"
                        >
                          <MoreVertical size={16} />
                        </button>
                        {openMenuId === session.id && (
                          <div className="tie-pop-in absolute right-0 z-20 mt-1 w-48 rounded-lg border border-zinc-700 bg-zinc-900 py-1 shadow-xl">
                            {session.executive_summary && (
                              <button
                                type="button"
                                onClick={() => { setSummarySession(session); setOpenMenuId(null); }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-zinc-300 hover:bg-zinc-800"
                              >
                                <FileText size={14} className="text-cyan-400" />
                                {t("controlAiOpinion")}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => { setPendingDelete(session); setOpenMenuId(null); }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-rose-300 hover:bg-zinc-800"
                            >
                              <Trash2 size={14} />
                              {t("controlDelete")}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t("controlDeleteTitle")}
        message={pendingDelete ? t("controlDeleteBody", { name: pendingDelete.candidate_name }) : ""}
        confirmLabel={t("controlDelete")}
        cancelLabel={t("cancel")}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />

      {summarySession && (
        <div className="tie-fade-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-16 backdrop-blur-sm sm:items-center sm:pt-4">
          <div className="tie-modal-in my-4 w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl shadow-black/50">
            {/* Header con branding */}
            <div className="border-b border-zinc-800 bg-gradient-to-r from-cyan-500/10 via-zinc-900 to-zinc-900 px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-cyan-400/90">
                      {t("controlAiOpinion")}
                    </p>
                    <h3 className="truncate text-base font-semibold text-zinc-100">
                      {summarySession.candidate_name}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {trackLabel(summarySession.role_track)} · {difficultyLabel(summarySession.difficulty)}
                      {summarySession.overall_score !== null && (
                        <span className="ml-2 font-medium text-zinc-300">
                          · {summarySession.overall_score.toFixed(1)}/10
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSummarySession(null)}
                  className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                  aria-label={t("close")}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="max-h-[min(60vh,28rem)] overflow-y-auto px-5 py-4">
              {summarySession.executive_summary ? (
                <div className="space-y-3">
                  <TranslationNotice status={trStatus} onRetry={trRetry} />
                  <div className="space-y-3 text-sm leading-relaxed text-zinc-300 whitespace-pre-wrap">
                    {tr(summarySession.executive_summary, summarySession.summary_lang)}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-zinc-500">{t("controlAiOpinionEmpty")}</p>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-950/50 px-5 py-3">
              <p className="text-[11px] text-zinc-600">TechInterview Edge AI</p>
              <button
                type="button"
                onClick={() => setSummarySession(null)}
                className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-cyan-500"
              >
                {t("close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
