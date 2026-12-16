import { useState, useCallback, useEffect, useRef } from "react";
import { Loader2, LogIn, UserPlus } from "lucide-react";
import { api, ApiError } from "./lib/api";
import {
  forgetActiveSession,
  readActiveSession,
  rememberActiveSession,
} from "./lib/activeSession";
import type { AuthUser, InterviewSession, InterviewTurn, InviteConfig } from "./types/api";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { IdleWarningDialog } from "./components/IdleWarningDialog";
import { GRACE_MS, useIdleTimeout } from "./hooks/useIdleTimeout";
import { SetupScreen } from "./pages/SetupScreen";
import { InterviewRoom } from "./pages/InterviewRoom";
import { ResultsDashboard } from "./pages/ResultsDashboard";
import { ControlCenter } from "./pages/ControlCenter";
import { LanguageToggle } from "./components/LanguageToggle";
import { AuthModal } from "./components/AuthModal";
import { SecurityModal } from "./components/SecurityModal";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { UserMenu } from "./components/UserMenu";
import { useI18n } from "./i18n/I18nContext";
import { LandingGate } from "./components/LandingGate";
import { TermsConsentCard } from "./components/TermsConsentCard";
import { hasValidConsent, recordConsent } from "./lib/consent";
import { TechiChat } from "./components/techi/TechiChat";
import { InterviewerChatDock } from "./components/techi/InterviewerChatDock";
import { endTechiSession } from "./lib/techiSession";
import { NetworkStatus } from "./components/NetworkStatus";
import { areAnimationsEnabled, useAnimationsEnabled } from "./lib/motion";
import { TransitionOverlay, type TransitionKind } from "./components/TransitionOverlay";

type View =
  | { name: "setup" }
  | {
      name: "interview";
      session: InterviewSession;
      currentTurn: InterviewTurn;
      turns: InterviewTurn[];
    }
  | { name: "results"; sessionId: string }
  | { name: "control" };

const INVITE_STORAGE_KEY = "tie_invite_token";

/** Lee el token de ?invite= o de sessionStorage (sobrevive al refresh). */
function readInviteToken(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("invite")?.trim();
    if (fromUrl) {
      sessionStorage.setItem(INVITE_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    const stored = sessionStorage.getItem(INVITE_STORAGE_KEY)?.trim();
    return stored && stored.length > 0 ? stored : null;
  } catch {
    return null;
  }
}

function clearStoredInviteToken() {
  try {
    sessionStorage.removeItem(INVITE_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("invite")) {
      url.searchParams.delete("invite");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  } catch {
    /* ignore */
  }
}

function ensureInviteInUrl(token: string) {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get("invite") !== token) {
      url.searchParams.set("invite", token);
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  } catch {
    /* ignore */
  }
}

/** La app completa, con el estado de sesión disponible para todas las pantallas. */
export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

function AppContent() {
  const auth = useAuth();
  const [view, setView] = useState<View>({ name: "setup" });
  const [authModal, setAuthModal] = useState<"login" | "register" | null>(null);
  const [securityOpen, setSecurityOpen] = useState(false);
  const redirectedRef = useRef(false);
  // Si había una entrevista en curso antes de recargar, se recupera automáticamente.
  const [restoring, setRestoring] = useState(() => readActiveSession() !== null);
  const { t, lang } = useI18n();

  // Términos y condiciones + autorización de datos (Ley 1581 de 2012)
  const [consented, setConsented] = useState(() => hasValidConsent());
  const [termsOpen, setTermsOpen] = useState(false);
  const acceptConsent = useCallback(() => {
    recordConsent(lang);
    setConsented(true);
  }, [lang]);

  // ─── Modo invitación (candidato llega por enlace del entrevistador) ───
  const [inviteToken, setInviteToken] = useState<string | null>(() => readInviteToken());
  const [inviteLoading, setInviteLoading] = useState(() => !!inviteToken);
  const [inviteValid, setInviteValid] = useState(false);
  const [inviteConfig, setInviteConfig] = useState<InviteConfig | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [lastAbandonedId, setLastAbandonedId] = useState<string | null>(null);
  const [pendingExitConfirm, setPendingExitConfirm] = useState(false);
  const [exiting, setExiting] = useState(false);
  // Bienvenida: aparece siempre que alguien entra al sistema (cada carga de la página)
  // (si la persona quitó las animaciones, no se muestra: entra directo)
  const animationsOn = useAnimationsEnabled();
  const [showLanding, setShowLanding] = useState(() => areAnimationsEnabled());
  // true mientras el sistema aparece con difuminado tras pulsar "Ingresar"
  const [revealing, setRevealing] = useState(false);
  const [transition, setTransition] = useState<{
    kind: TransitionKind;
    message: string;
    subMessage?: string;
    durationMs?: number;
    leaving?: boolean;
  } | null>(null);
  const pendingAuthUser = useRef<AuthUser | null>(null);
  const revealTimer = useRef<number | undefined>(undefined);

  /** Hace que el sistema aparezca con difuminado (cabecera y contenido, uno tras otro). */
  const startReveal = useCallback(() => {
    setRevealing(true);
    window.clearTimeout(revealTimer.current);
    revealTimer.current = window.setTimeout(() => setRevealing(false), 2800);
  }, []);

  // Resolver el token al montar (solo una vez).
  useEffect(() => {
    if (!inviteToken) {
      setInviteLoading(false);
      return;
    }

    let cancelled = false;
    api
      .resolveInvite(inviteToken)
      .then((data) => {
        if (cancelled) return;
        if (data.valid && data.config) {
          setInviteValid(true);
          setInviteConfig(data.config);
          if (inviteToken) ensureInviteInUrl(inviteToken);
        } else if (data.valid && !data.config) {
          setInviteError("inviteNoConfig");
        } else {
          setInviteError("inviteInvalid");
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: string }).message)
            : "";
        if (/expir/i.test(msg)) setInviteError("inviteExpired");
        else setInviteError("inviteInvalid");
      })
      .finally(() => {
        if (!cancelled) setInviteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [inviteToken]);

  /** true = el candidato está en el flujo limpio de invitación. */
  const isInviteMode = !!inviteToken && inviteValid && !!inviteConfig;

  const startInterview = useCallback(
    (session: InterviewSession, currentTurn: InterviewTurn) => {
      rememberActiveSession(session.id);
      // Mantiene ?invite= en la URL / sessionStorage para que un refresh no pierda el modo candidato.
      setView({
        name: "interview",
        session,
        currentTurn,
        turns: [currentTurn],
      });
    },
    []
  );

  const resumeInterview = useCallback(
    (session: InterviewSession, turns: InterviewTurn[]) => {
      const unanswered = turns.find((t) => !t.answered_at);
      if (!unanswered) {
        forgetActiveSession();
        setView({ name: "results", sessionId: session.id });
        return;
      }
      rememberActiveSession(session.id);
      setView({
        name: "interview",
        session,
        currentTurn: unanswered,
        turns,
      });
    },
    []
  );

  const onAnswered = useCallback(
    (
      evaluated: InterviewTurn,
      next: InterviewTurn | null,
      session: InterviewSession
    ) => {
      if (view.name !== "interview") return;

      const updatedTurns = view.turns.map((t) =>
        t.id === evaluated.id ? evaluated : t
      );
      if (next) {
        updatedTurns.push(next);
        setView({
          name: "interview",
          session,
          currentTurn: next,
          turns: updatedTurns,
        });
      } else {
        forgetActiveSession();
        // Primero se muestran los resultados (también a quien entró por enlace).
        // La despedida animada solo aparece cuando sale de ver los resultados.
        setView({ name: "results", sessionId: session.id });
      }
    },
    [view]
  );

  /** Participante por enlace: al salir de los resultados → despedida animada → bienvenida. */
  const leaveInviteResults = useCallback(() => {
    if (transition) return;
    setTransition({
      kind: "finish-interview",
      message: t("transitionFinishTitle"),
      subMessage: t("transitionFinishSub"),
    });
  }, [transition, t]);

  /** Pide confirmación antes de abandonar una entrevista en curso. */
  const requestExit = useCallback(() => {
    if (view.name === "interview" && view.session.status === "in_progress") {
      setPendingExitConfirm(true);
      return;
    }
    // Resultados, bloqueada, etc.: salir sin marcar descartada de nuevo.
    forgetActiveSession();
    setView({ name: "setup" });
  }, [view]);

  /** Participante por enlace: pantalla de carga y regreso a la pantalla del enlace (otro intento). */
  const leaveToInviteScreen = useCallback(() => {
    setPendingExitConfirm(false);
    forgetActiveSession();
    setTransition({
      kind: "leave-interview",
      message: t("transitionLeaveTitle"),
      subMessage: t("transitionLeaveSub"),
      durationMs: 4000,
    });
  }, [t]);

  /** Confirma salida: marca Descartada y vuelve al setup (modo invite si aplica). */
  const confirmExit = useCallback(async () => {
    setExiting(true);
    let abandonedId: string | null = null;
    try {
      if (view.name === "interview" && view.session.status === "in_progress") {
        try {
          const { session } = await api.abandonSession(view.session.id);
          abandonedId = session.id;
        } catch {
          abandonedId = view.session.id;
        }
      }
      if (abandonedId) setLastAbandonedId(abandonedId);
      if (isInviteMode) {
        leaveToInviteScreen();
        return;
      }
      forgetActiveSession();
      setPendingExitConfirm(false);
      setView({ name: "setup" });
    } finally {
      setExiting(false);
    }
  }, [view, isInviteMode, leaveToInviteScreen]);

  const goHome = requestExit;

  /**
   * Prueba bloqueada por actividad sospechosa: se sale directo, sin aviso de "perderás tu prueba".
   * No se marca como Descartada: sigue Bloqueada.
   */
  const leaveBlocked = useCallback(() => {
    if (isInviteMode) {
      leaveToInviteScreen();
      return;
    }
    setPendingExitConfirm(false);
    forgetActiveSession();
    setView({ name: "setup" });
  }, [isInviteMode, leaveToInviteScreen]);

  /** "Realizar la prueba luego": sale sin descartar; la sesión queda en curso y se reanuda desde el historial. */
  const postponeInterview = useCallback(() => {
    forgetActiveSession();
    setView({ name: "setup" });
  }, []);

  /** Sale del modo invitación y va al panel principal (historial del navegador). */
  // Cambia al terminar/salir de la prueba: borra el chat y reinicia TECHI desde cero
  const [chatEpoch, setChatEpoch] = useState(0);
  const resetChat = useCallback(() => {
    endTechiSession();
    setChatEpoch((n) => n + 1);
  }, []);

  const goMainPanel = useCallback(() => {
    resetChat();
    clearStoredInviteToken();
    setInviteToken(null);
    setInviteError(null);
    setInviteValid(false);
    setInviteConfig(null);
    setView({ name: "setup" });
    // Bienvenida ("Practica tu teoría. Ponla a prueba."); al pulsar Ingresar llega al panel principal
    if (areAnimationsEnabled()) setShowLanding(true);
  }, [resetChat]);

  const viewResults = useCallback((sessionId: string) => {
    forgetActiveSession();
    setView({ name: "results", sessionId });
  }, []);

  // Al abrir/recargar la página: vuelve a la pregunta exacta donde se quedó el usuario.
  useEffect(() => {
    const activeId = readActiveSession();
    if (!activeId) return;

    let cancelled = false;
    api
      .getSession(activeId)
      .then(({ session, turns }) => {
        if (cancelled) return;
        if (session.status === "in_progress" && turns.some((t) => !t.answered_at)) {
          resumeInterview(session, turns);
        } else {
          forgetActiveSession();
        }
      })
      .catch((err) => {
        // Si ya no existe se olvida; si fue un fallo de red se conserva para el próximo intento.
        if (err instanceof ApiError && err.code === "NOT_FOUND") forgetActiveSession();
      })
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });

    return () => {
      cancelled = true;
    };
  }, [resumeInterview]);

  // Un entrevistador que abre la página cae directo en su centro de control
  // (una sola vez, y solo si no estaba en medio de una entrevista y NO viene por invite).
  useEffect(() => {
    if (redirectedRef.current || auth.loading || restoring || inviteToken) return;
    redirectedRef.current = true;
    if (auth.user?.role === "interviewer" && view.name === "setup") {
      setView({ name: "control" });
      // Si la bienvenida está en pantalla, ella se encarga de la aparición
      if (!showLanding) startReveal();
    }
  }, [auth.loading, auth.user, restoring, view.name, inviteToken, showLanding, startReveal]);

  const onAuthenticated = useCallback(
    (user: AuthUser, opts?: { isNew?: boolean }) => {
      redirectedRef.current = true;
      pendingAuthUser.current = user;
      if (user.role === "interviewer" && view.name === "setup" && !inviteToken) {
        setTransition({
          kind: "enter-control",
          message: t("transitionEnterControl"),
        });
        return;
      }
      if (user.role !== "interviewer") {
        // Cuenta nueva sin empresa: bienvenida. Inicio de sesión normal: "Ingresando con tu usuario".
        setTransition(
          opts?.isNew
            ? { kind: "welcome-practice", message: t("transitionWelcomePractice") }
            : { kind: "login-practice", message: t("transitionLoginPractice") }
        );
      }
    },
    [view.name, inviteToken, t]
  );

  /** La carga llegó al 100 %: se cambia de pantalla detrás y la transición se disuelve. */
  const finishTransition = useCallback(async () => {
    const kind = transition?.kind;
    if (kind === "finish-interview" || kind === "leave-interview") resetChat();
    if (kind === "finish-interview") {
      // Termina el vínculo con el enlace: de aquí en adelante practica por su cuenta.
      clearStoredInviteToken();
      setInviteToken(null);
      setInviteError(null);
      setInviteValid(false);
      setInviteConfig(null);
      setView({ name: "setup" });
      pendingAuthUser.current = null;
      if (areAnimationsEnabled()) setShowLanding(true); // la bienvenida cubre la pantalla; "Ingresar" lleva a las pruebas
      setTransition(null);
      return;
    }
    if (kind === "leave-interview") {
      setView({ name: "setup" }); // sigue en modo invitación: aparece la pantalla del enlace
    } else if (kind === "enter-control") {
      setView({ name: "control" });
    } else if (kind === "logout-interviewer" || kind === "logout-practice") {
      // La sesión se cierra al final, para que durante la animación no se vea el cambio.
      await auth.logout();
      setView({ name: "setup" });
    }
    pendingAuthUser.current = null;
    // En el login/registro de práctica la pantalla de fondo no cambia: no hace falta re-aparecer
    if (kind !== "login-practice" && kind !== "welcome-practice") startReveal();
    setTransition((prev) => (prev ? { ...prev, leaving: true } : prev));
    window.setTimeout(() => setTransition(null), 950);
  }, [transition, auth, startReveal, resetChat]);

  // Sin animaciones: las pantallas de carga se saltan y el cambio ocurre al instante
  const finishingRef = useRef(false);
  useEffect(() => {
    if (!transition) {
      finishingRef.current = false;
      return;
    }
    if (animationsOn || transition.leaving || finishingRef.current) return;
    finishingRef.current = true;
    void finishTransition();
  }, [transition, animationsOn, finishTransition]);

  const signOut = useCallback(() => {
    if (transition) return;
    if (auth.user?.role === "interviewer") {
      setTransition({
        kind: "logout-interviewer",
        message: t("transitionLogoutInterviewer"),
        subMessage: t("transitionThanks"),
      });
    } else {
      setTransition({
        kind: "logout-practice",
        message: t("transitionLogoutPractice"),
      });
    }
  }, [auth.user, transition, t]);

  // Cierre por inactividad: 5 min sin actividad → aviso con conteo de 3 min → se cierra la sesión.
  // Se pausa durante una entrevista en curso (ya tiene su propio temporizador y antitrampa).
  const interviewRunning = view.name === "interview" && view.session.status === "in_progress";
  const idle = useIdleTimeout({
    enabled: !!auth.user && !interviewRunning && !transition,
    onLogout: signOut,
  });

  // El centro de control es solo para entrevistadores
  const shown: View =
    view.name === "control" && auth.user?.role !== "interviewer" ? { name: "setup" } : view;

  // En modo invite no se muestran los botones de cuenta.
  const hideAuthButtons = isInviteMode || (!!inviteToken && inviteLoading);

  return (
    <div className="min-h-dvh bg-zinc-950 text-zinc-100">
      {showLanding && (
        <LandingGate
          onEnter={startReveal}
          invite={!!inviteToken}
          needsConsent={!consented}
          onConsent={acceptConsent}
          onDone={() => setShowLanding(false)}
        />
      )}
      {transition && animationsOn && (
        <TransitionOverlay
          kind={transition.kind}
          message={transition.message}
          subMessage={transition.subMessage}
          durationMs={transition.durationMs}
          leaving={transition.leaving}
          onDone={() => void finishTransition()}
        />
      )}
      {/* Barra superior fija con el selector de idioma */}
      <header className={`${revealing ? "tie-reveal tie-reveal-header " : ""}sticky top-0 z-50 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/90 px-4 py-3 backdrop-blur-md sm:px-6`}>
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100 sm:text-base">
              {t("appTitle")}
            </h1>
            <p className="hidden text-xs text-zinc-500 sm:block">
              {t("appSubtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!auth.loading &&
            !hideAuthButtons &&
            (auth.user ? (
              <UserMenu
                onOpenControl={() => setView({ name: "control" })}
                onNewInterview={goHome}
                onSecurity={() => setSecurityOpen(true)}
                onSignOut={signOut}
              />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setAuthModal("login")}
                  aria-label={t("authSignIn")}
                  title={t("authSignIn")}
                  className="flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-sm font-medium text-cyan-300 transition hover:border-cyan-400 hover:bg-cyan-500/20"
                >
                  <LogIn size={15} />
                  <span className="hidden sm:inline">{t("authSignIn")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModal("register")}
                  aria-label={t("authCreateAccount")}
                  title={t("authCreateAccount")}
                  className="flex items-center gap-2 rounded-lg bg-cyan-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-cyan-500"
                >
                  <UserPlus size={15} />
                  <span className="hidden sm:inline">{t("authCreateAccount")}</span>
                </button>
              </>
            ))}
          <LanguageToggle />
        </div>
      </header>

      {/* Contenido de cada pantalla */}
      <main className={revealing ? "tie-reveal tie-reveal-main" : undefined}>
        {/* Al cambiar de pantalla (Centro de control ⇄ Nueva entrevista ⇄ Resultados…) entra con difuminado */}
        <div key={shown.name} className="tie-route-in">
        {(restoring || inviteLoading) && (
          <div className="flex items-center justify-center gap-3 py-24 text-zinc-400">
            <Loader2 size={20} className="animate-spin text-cyan-400" />
            <span className="text-sm">
              {inviteLoading ? t("inviteResolving") : t("restoring")}
            </span>
          </div>
        )}

        {!restoring && !inviteLoading && inviteToken && inviteError && (
          <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-6">
              <p className="text-sm text-rose-300">
                {inviteError === "inviteNoConfig"
                  ? t("inviteNoConfig")
                  : inviteError === "inviteExpired"
                    ? t("inviteExpired")
                    : t("inviteInvalid")}
              </p>
            </div>
            <p className="text-xs text-zinc-500">{t("inviteContactInterviewer")}</p>
            {/* Solo cuando el enlace no funciona: salir del modo invitación */}
            <button
              type="button"
              onClick={goMainPanel}
              className="mt-2 inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 px-5 py-2.5 text-sm text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100"
            >
              {t("inviteGoMainPanel")}
            </button>
          </div>
        )}

        {!restoring && !inviteLoading && shown.name === "setup" && !(inviteToken && inviteError) && (
          <SetupScreen
            // Al iniciar o cerrar sesión se vuelve a cargar el historial
            key={auth.user?.id ?? (isInviteMode ? `invite-${inviteToken}` : "anon")}
            onStart={startInterview}
            onResume={resumeInterview}
            onViewResults={viewResults}
            inviteMode={isInviteMode}
            inviteToken={isInviteMode ? inviteToken : null}
            inviteConfig={isInviteMode ? inviteConfig : null}
            lastAbandonedId={lastAbandonedId}
            onGoMainPanel={goMainPanel}
          />
        )}

        {!restoring && !inviteLoading && shown.name === "interview" && (
          <InterviewRoom
            session={shown.session}
            currentTurn={shown.currentTurn}
            turns={shown.turns}
            onAnswered={onAnswered}
            onExit={goHome}
            onExitBlocked={leaveBlocked}
            // Solo quien NO entró por enlace del entrevistador puede dejar la prueba para después
            onPostpone={isInviteMode ? undefined : postponeInterview}
          />
        )}

        {!restoring && !inviteLoading && shown.name === "results" && (
          <ResultsDashboard
            sessionId={shown.sessionId}
            onBack={isInviteMode ? leaveInviteResults : goHome}
          />
        )}

        {!restoring && !inviteLoading && shown.name === "control" && (
          <ControlCenter onSecurity={() => setSecurityOpen(true)} onSignOut={signOut} />
        )}
        </div>
      </main>

      {/* Indicador de conexión: en invite sube encima del FAB de TECHI; en el resto queda abajo a la derecha */}
      <NetworkStatus
        elevateForChat={
          !!inviteToken &&
          !showLanding &&
          !restoring &&
          !inviteLoading &&
          ((isInviteMode && (shown.name === "setup" || shown.name === "interview")) || !!inviteError)
        }
      />

      {/* TECHI: agente IA + chat con el entrevistador. Solo para participantes con enlace compartido */}
      {inviteToken &&
        !showLanding &&
        !restoring &&
        !inviteLoading &&
        ((isInviteMode && (shown.name === "setup" || shown.name === "interview")) || !!inviteError) && (
        <TechiChat
          key={chatEpoch}
          inviteToken={inviteToken}
          linkProblem={!!inviteError}
          candidateName={shown.name === "interview" ? shown.session.candidate_name : undefined}
        />
      )}
      {/* Panel del entrevistador: solicitudes de chat y conversaciones en vivo */}
      {auth.user?.role === "interviewer" && !showLanding && <InterviewerChatDock />}

      {/* Si alguien no pasó por la bienvenida y aún no aceptó, se pide antes de usar la plataforma */}
      <TermsConsentCard
        open={!showLanding && !consented}
        onAccept={acceptConsent}
        onDecline={() => undefined}
      />
      <TermsConsentCard
        open={termsOpen}
        readOnly
        onAccept={() => undefined}
        onDecline={() => setTermsOpen(false)}
      />
      {consented && !showLanding && view.name !== "interview" && (
        <button
          type="button"
          onClick={() => setTermsOpen(true)}
          className="fixed bottom-2 left-3 z-10 text-[11px] text-zinc-600 underline-offset-2 transition hover:text-cyan-400 hover:underline"
        >
          {lang === "es" ? "Términos y privacidad" : "Terms and privacy"}
        </button>
      )}
      <IdleWarningDialog
        open={idle.showPrompt}
        secondsLeft={idle.secondsLeft}
        totalSeconds={Math.floor(GRACE_MS / 1000)}
        onStay={idle.staySignedIn}
        onSignOut={idle.signOutNow}
      />
      <ConfirmDialog
        open={pendingExitConfirm}
        title={t("exitConfirmTitle")}
        message={isInviteMode ? t("exitConfirmMessage") : t("exitConfirmMessagePractice")}
        confirmLabel={exiting ? t("exitConfirmWorking") : t("exitConfirmYes")}
        cancelLabel={t("exitConfirmStay")}
        loading={exiting}
        onConfirm={() => void confirmExit()}
        onCancel={() => {
          if (!exiting) setPendingExitConfirm(false);
        }}
      />
      <AuthModal
        open={authModal !== null}
        initialView={authModal ?? "login"}
        onClose={() => setAuthModal(null)}
        onAuthenticated={onAuthenticated}
      />
      <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />
    </div>
  );
}
