import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, X, Zap } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n/I18nContext";
import { api } from "../lib/api";
import { useFocusTrap } from "../lib/useFocusTrap";
import { PasswordField } from "./FormFields";
import { RecoveryCodeCard } from "./RecoveryCodeCard";

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Seguridad: cambiar contraseña + generar código de recuperación (layout horizontal). */
export function SecurityModal({ open, onClose }: Props) {
  const { t, errorMessage } = useI18n();
  const { user } = useAuth();
  const dialogRef = useRef<HTMLDivElement>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [regenPassword, setRegenPassword] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);

  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (!open) return;
    setCurrent("");
    setNext("");
    setConfirm("");
    setChangeError(null);
    setChanged(false);
    setSubmitted(false);
    setRegenPassword("");
    setRegenError(null);
    setNewCode(null);
  }, [open]);

  const locked = newCode !== null || changing || regenerating;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, locked, onClose]);

  if (!open || !user) return null;

  const mismatch = confirm.length > 0 && next !== confirm ? t("authErrPasswordMismatch") : null;
  const tooShort = next.length < 8 ? t("authErrPasswordShort") : null;

  const submitChange = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setChanged(false);
    if (current.length === 0 || tooShort || next !== confirm) return;

    setChanging(true);
    setChangeError(null);
    try {
      await api.changePassword({
        current_password: current,
        new_password: next,
        new_password_confirm: confirm,
      });
      setChanged(true);
      setCurrent("");
      setNext("");
      setConfirm("");
      setSubmitted(false);
    } catch (err) {
      setChangeError(errorMessage(err));
    } finally {
      setChanging(false);
    }
  };

  const submitRegen = async (e: FormEvent) => {
    e.preventDefault();
    if (regenPassword.length === 0) return;
    setRegenerating(true);
    setRegenError(null);
    try {
      const { recovery_code } = await api.regenerateRecoveryCode(regenPassword);
      setNewCode(recovery_code);
      setRegenPassword("");
    } catch (err) {
      setRegenError(errorMessage(err));
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div
      className="tie-fade-in fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/70 px-4 pb-10 pt-16 backdrop-blur-sm sm:items-center sm:pt-6"
      onClick={() => {
        if (!locked) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="security-title"
        onClick={(e) => e.stopPropagation()}
        className="tie-modal-in my-2 w-full max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl sm:my-4 sm:p-6"
      >
        {/* Título */}
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id="security-title" className="text-lg font-semibold text-zinc-100">
            {t("securityTitle")}
          </h2>
          {newCode === null && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t("authClose")}
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {newCode !== null ? (
          <RecoveryCodeCard code={newCode} username={user.username} onDone={() => setNewCode(null)} />
        ) : (
          /* Dos columnas en desktop, apiladas en móvil */
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
            {/* ─── Columna izquierda: cambiar contraseña ─── */}
            <form onSubmit={submitChange} className="min-w-0 space-y-4" noValidate>
              <h3 className="text-sm font-medium text-zinc-300">{t("securityChangePassword")}</h3>

              {changed && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300"
                >
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                  {t("securityPasswordChanged")}
                </div>
              )}
              {changeError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
                >
                  {changeError}
                </div>
              )}

              <PasswordField
                label={t("securityCurrentPassword")}
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                error={submitted && current.length === 0 ? t("securityCurrentPassword") + " *" : null}
                autoComplete="current-password"
              />
              <PasswordField
                label={t("authNewPassword")}
                value={next}
                onChange={(e) => setNext(e.target.value)}
                error={submitted ? tooShort : null}
                hint={t("authPasswordHint")}
                autoComplete="new-password"
              />
              <PasswordField
                label={t("authNewPasswordConfirm")}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                error={
                  mismatch ??
                  (submitted && next !== confirm ? t("authErrPasswordMismatch") : null)
                }
                autoComplete="new-password"
              />
              <button
                type="submit"
                disabled={changing}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 py-2.5 text-sm font-medium text-white shadow-sm shadow-cyan-900/20 transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-cyan-600 disabled:opacity-40"
              >
                {changing && <Loader2 size={15} className="animate-spin" />}
                {changing ? t("authWorking") : t("securityChangePassword")}
              </button>
            </form>

            {/* ─── Columna derecha: código de recuperación ─── */}
            <form onSubmit={submitRegen} className="flex min-w-0 flex-col space-y-4" noValidate>
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-zinc-300">{t("securityRegenTitle")}</h3>
                <p className="text-xs leading-relaxed text-zinc-500">{t("securityRegenBody")}</p>
              </div>

              {/* Tarjeta de marca: rayo + nombre del sistema */}
              <div className="flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-cyan-500/40 bg-cyan-500/5 px-3.5 py-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
                  <Zap size={18} strokeWidth={2.25} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold tracking-tight text-zinc-100">
                    TechInterview Edge AI
                  </p>
                  <p className="truncate text-[11px] text-zinc-500">{t("appSubtitle")}</p>
                </div>
              </div>

              {regenError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
                >
                  {regenError}
                </div>
              )}

              <PasswordField
                label={t("securityCurrentPassword")}
                value={regenPassword}
                onChange={(e) => setRegenPassword(e.target.value)}
                autoComplete="current-password"
                id="regen-password"
              />

              <button
                type="submit"
                disabled={regenerating}
                className="mt-auto flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500 disabled:opacity-60"
              >
                {regenerating && <Loader2 size={15} className="animate-spin" />}
                {t("securityRegenButton")}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
