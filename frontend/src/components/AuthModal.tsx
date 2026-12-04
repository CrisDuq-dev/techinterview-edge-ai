import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n/I18nContext";
import { useFocusTrap } from "../lib/useFocusTrap";
import type { AuthUser } from "../types/api";
import { PasswordField, TextField } from "./FormFields";
import { filterPersonNameInput, isValidPersonName, NAME_MAX_LENGTH } from "../lib/nameRules";
import { RecoveryCodeCard } from "./RecoveryCodeCard";

type View = "login" | "register" | "recover" | "code";

interface Props {
  open: boolean;
  /** Pestaña con la que se abre. */
  initialView: "login" | "register";
  onClose: () => void;
  /** Se llama cuando la persona ya quedó con la sesión iniciada y terminó el proceso. */
  onAuthenticated: (user: AuthUser, opts?: { isNew?: boolean }) => void;
}

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

/** "Laura Gómez" → "laura.gomez" (sin tildes ni espacios). */
export function suggestUsername(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 30);
}

export function AuthModal({ open, initialView, onClose, onAuthenticated }: Props) {
  const { t, errorMessage } = useI18n();
  const auth = useAuth();
  const dialogRef = useRef<HTMLDivElement>(null);

  const [view, setView] = useState<View>(initialView);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Campos
  const [displayName, setDisplayName] = useState("");
  const [company, setCompany] = useState("");
  const [noCompany, setNoCompany] = useState(false);
  const [username, setUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");

  // Código recién generado (se muestra una sola vez) y la cuenta a la que pertenece
  const [shown, setShown] = useState<{ code: string; user: AuthUser; isNew?: boolean } | null>(null);

  useFocusTrap(dialogRef, open);

  // Al abrir: formulario limpio en la pestaña pedida
  useEffect(() => {
    if (!open) return;
    setView(initialView);
    setBusy(false);
    setError(null);
    setSubmitted(false);
    setDisplayName("");
    setCompany("");
    setNoCompany(false);
    setUsername("");
    setUsernameTouched(false);
    setPassword("");
    setPasswordConfirm("");
    setRecoveryCode("");
    setShown(null);
  }, [open, initialView]);

  // Mientras se muestra el código no se puede cerrar con Esc ni haciendo clic fuera
  const locked = view === "code" || busy;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, locked, onClose]);

  if (!open) return null;

  const switchView = (next: View) => {
    setView(next);
    setError(null);
    setSubmitted(false);
    setPassword("");
    setPasswordConfirm("");
  };

  const onNameChange = (value: string) => {
    const filtered = filterPersonNameInput(value);
    setDisplayName(filtered);
    // El usuario se sugiere solo mientras la persona no lo haya escrito a mano
    if (!usernameTouched) setUsername(suggestUsername(filtered));
  };

  // ── Validación en el navegador (el servidor valida lo mismo) ──
  const normalizedUser = username.trim().toLowerCase();
  const errors = {
    name: !isValidPersonName(displayName) ? t("authErrNameInvalid") : null,
    company: !noCompany && company.trim().length < 2 ? t("authErrCompanyRequired") : null,
    username: !USERNAME_RE.test(normalizedUser) ? t("authErrUsernameInvalid") : null,
    password: password.length < 8 ? t("authErrPasswordShort") : null,
    mismatch:
      passwordConfirm.length > 0 && password !== passwordConfirm
        ? t("authErrPasswordMismatch")
        : submitted && password !== passwordConfirm
          ? t("authErrPasswordMismatch")
          : null,
    code: recoveryCode.replace(/[^a-z0-9]/gi, "").length < 20 ? t("authErrCodeIncomplete") : null,
  };
  const show = (msg: string | null) => (submitted ? msg : null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const finish = (user: AuthUser, opts?: { isNew?: boolean }) => {
    onClose();
    onAuthenticated(user, opts);
  };

  const submitLogin = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!USERNAME_RE.test(normalizedUser) || password.length === 0) return;
    void run(async () => finish(await auth.login(normalizedUser, password)));
  };

  const submitRegister = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.name || errors.company || errors.username || errors.password || password !== passwordConfirm)
      return;
    void run(async () => {
      const result = await auth.register({
        account_type: noCompany ? "practice" : "interviewer",
        display_name: displayName.trim(),
        company: noCompany ? null : company.trim(),
        username: normalizedUser,
        password,
        password_confirm: passwordConfirm,
      });
      setShown({ code: result.recovery_code, user: result.user, isNew: true });
      setView("code");
    });
  };

  const submitRecover = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.username || errors.code || errors.password || password !== passwordConfirm) return;
    void run(async () => {
      const result = await auth.recover({
        username: normalizedUser,
        recovery_code: recoveryCode,
        new_password: password,
        new_password_confirm: passwordConfirm,
      });
      setShown({ code: result.recovery_code, user: result.user, isNew: false });
      setView("code");
    });
  };

  const title =
    view === "login"
      ? t("authSignInTitle")
      : view === "register"
        ? t("authRegisterTitle")
        : view === "recover"
          ? t("authRecoverTitle")
          : t("authSaveCodeTitle");

  const submitButton = (label: string) => (
    <button
      type="submit"
      disabled={busy}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500 disabled:opacity-60"
    >
      {busy && <Loader2 size={15} className="animate-spin" />}
      {busy ? t("authWorking") : label}
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center tie-fade-in"
      onClick={() => {
        if (!locked) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        onClick={(e) => e.stopPropagation()}
        className={`my-4 w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl transition-[max-width] duration-300 ease-out tie-modal-in ${
          view === "register" || view === "login" ? "max-w-2xl" : "max-w-md"
        }`}
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id="auth-title" className="text-lg font-semibold text-zinc-100">
            {view === "code" ? t("authCreateAccount") : title}
          </h2>
          {view !== "code" && (
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label={t("authClose")}
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-40"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Pestañas Entrar / Crear cuenta */}
        {(view === "login" || view === "register") && (
          <div role="tablist" className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-zinc-950 p-1">
            {(["login", "register"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => switchView(v)}
                className={`rounded-md py-1.5 text-sm transition ${
                  view === v
                    ? "bg-zinc-800 text-cyan-300"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {v === "login" ? t("authSignIn") : t("authCreateAccount")}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
          >
            {error}
          </div>
        )}

        {view === "login" && (
          <form
            key="login"
            onSubmit={submitLogin}
            className="tie-view-in grid grid-cols-1 items-start gap-x-5 gap-y-4 sm:grid-cols-2"
            noValidate
          >
            <TextField
              label={t("authUsername")}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
            <PasswordField
              label={t("authPassword")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => switchView("recover")}
              className="self-center text-left text-sm text-cyan-400 transition hover:text-cyan-300"
            >
              {t("authForgot")}
            </button>
            {submitButton(t("authSignIn"))}
          </form>
        )}

        {view === "register" && (
          <form
            key="register"
            onSubmit={submitRegister}
            className="tie-view-in grid grid-cols-1 items-start gap-x-5 gap-y-4 sm:grid-cols-2"
            noValidate
          >
            <TextField
              label={t("authName")}
              value={displayName}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder={t("authNamePlaceholder")}
              error={show(errors.name)}
              autoComplete="name"
              maxLength={NAME_MAX_LENGTH}
              autoFocus
              action={
                <span className="tabular-nums text-xs text-zinc-500">
                  {displayName.length}/{NAME_MAX_LENGTH}
                </span>
              }
            />
            <TextField
              label={t("authCompany")}
              value={noCompany ? "" : company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder={t("authCompanyPlaceholder")}
              disabled={noCompany}
              error={show(errors.company)}
              hint={noCompany ? t("authNoCompanyHint") : t("authCompanyHint")}
              autoComplete="organization"
              maxLength={80}
              action={
                <button
                  type="button"
                  role="switch"
                  aria-checked={noCompany}
                  onClick={() => setNoCompany((v) => !v)}
                  className={`rounded-full border px-3 py-0.5 text-xs transition ${
                    noCompany
                      ? "border-cyan-500 bg-cyan-500/15 text-cyan-300"
                      : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {t("authNoCompany")}
                </button>
              }
            />
            <TextField
              label={t("authUsername")}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setUsernameTouched(true);
              }}
              error={show(errors.username)}
              hint={t("authUsernameHint")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={30}
            />
            <PasswordField
              label={t("authPassword")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={show(errors.password)}
              hint={t("authPasswordHint")}
              autoComplete="new-password"
            />
            <PasswordField
              label={t("authPasswordConfirm")}
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              error={errors.mismatch}
              autoComplete="new-password"
            />
            <div className="sm:self-end">{submitButton(t("authCreateAccount"))}</div>
          </form>
        )}

        {view === "recover" && (
          <form onSubmit={submitRecover} className="space-y-4" noValidate>
            <p className="text-sm leading-relaxed text-zinc-400">{t("authRecoverIntro")}</p>
            <TextField
              label={t("authUsername")}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={show(errors.username)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
            <TextField
              label={t("authRecoveryCode")}
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              error={show(errors.code)}
              placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
            <PasswordField
              label={t("authNewPassword")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={show(errors.password)}
              hint={t("authPasswordHint")}
              autoComplete="new-password"
            />
            <PasswordField
              label={t("authNewPasswordConfirm")}
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              error={errors.mismatch}
              autoComplete="new-password"
            />
            {submitButton(t("authRecoverSubmit"))}
            <button
              type="button"
              onClick={() => switchView("login")}
              className="w-full text-center text-sm text-cyan-400 transition hover:text-cyan-300"
            >
              {t("authBackToSignIn")}
            </button>
          </form>
        )}

        {view === "code" && shown && (
          <RecoveryCodeCard
            code={shown.code}
            username={shown.user.username}
            onDone={() => finish(shown.user, { isNew: !!shown.isNew })}
          />
        )}
      </div>
    </div>
  );
}
