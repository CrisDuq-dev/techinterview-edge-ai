import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { useI18n } from "../i18n/I18nContext";
import { TermsConsentCard } from "./TermsConsentCard";

const STORAGE_KEY = "tie_landing_seen_v1";
/** Lo que dura el difuminado de salida antes de quitar la pantalla. */
const LEAVE_MS = 1000;

export function hasSeenLanding(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return true; // si no hay storage, no bloquear
  }
}

const INVITE_SEEN_KEY = "tie_landing_invite_seen_v1";

/** Para el candidato que llega por enlace: la bienvenida se muestra una vez por sesión del navegador. */
export function hasSeenInviteLanding(): boolean {
  try {
    return sessionStorage.getItem(INVITE_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markLandingSeen(invite = false) {
  if (invite) {
    try {
      sessionStorage.setItem(INVITE_SEEN_KEY, "1");
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    /* ignore */
  }
}

interface Props {
  /** Se llama al pulsar Ingresar: aquí empieza a aparecer el sistema. */
  onEnter: () => void;
  /** Se llama cuando terminó el difuminado y la pantalla ya se puede quitar. */
  onDone: () => void;
  /** Candidato que llegó por enlace de invitación. */
  invite?: boolean;
  /** true si aún no aceptó los términos vigentes: al pulsar Ingresar se muestra la tarjeta. */
  needsConsent?: boolean;
  /** Se llama cuando acepta los términos y la autorización de datos. */
  onConsent?: () => void;
}

/**
 * Primera visita en el navegador: logo → nombre → frase + texto + Ingresar.
 * Al ingresar, la pantalla se disuelve con un difuminado mientras el sistema aparece detrás.
 */
export function LandingGate({ onEnter, onDone, invite = false, needsConsent = false, onConsent }: Props) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<"logo" | "title" | "cta">("logo");
  const [leaving, setLeaving] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase("title"), 900);
    const t2 = window.setTimeout(() => setPhase("cta"), 1800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => onDoneRef.current(), LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [leaving]);

  const proceed = () => {
    if (leaving) return;
    markLandingSeen(invite);
    setLeaving(true);
    onEnter();
  };

  const handleEnter = () => {
    if (leaving) return;
    // Primero los términos y la autorización de datos; luego se entra a la plataforma.
    if (needsConsent) {
      setConsentOpen(true);
      return;
    }
    proceed();
  };

  return (
    <div
      className={`fixed inset-0 z-[80] flex flex-col items-center justify-center px-6 transition-all ease-out ${
        leaving
          ? "pointer-events-none bg-zinc-950/0 opacity-0 backdrop-blur-xl duration-[1000ms]"
          : "bg-zinc-950 opacity-100 backdrop-blur-none duration-300"
      }`}
    >
      {/* Todo el contenido se desenfoca y se agranda levemente al salir */}
      <div
        className={`tie-fade-soft flex flex-col items-center transition-all duration-[900ms] ease-out ${
          leaving ? "scale-105 blur-lg opacity-0" : "scale-100 blur-none opacity-100"
        }`}
      >
        <div
          className={`flex flex-col items-center transition-all duration-700 ${
            phase === "logo" ? "scale-110 opacity-100" : "scale-100 opacity-100"
          }`}
        >
          <BrandMark size="xl" spin={phase === "logo"} />
        </div>

        <div
          className={`mt-8 text-center transition-all duration-700 ${
            phase === "logo" ? "translate-y-4 opacity-0" : "translate-y-0 opacity-100"
          }`}
        >
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            TechInterview Edge AI
          </h1>
          <p className="mt-2 text-sm text-zinc-500">{t("appSubtitle")}</p>
        </div>

        <div
          className={`mt-12 flex max-w-md flex-col items-center gap-5 text-center transition-all duration-700 ${
            phase === "cta" ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
          }`}
        >
          <ChevronDown size={22} className="animate-bounce text-cyan-400/80" />
          <p className="text-lg font-semibold tracking-tight text-cyan-300 sm:text-xl">
            {t("landingTagline")}
          </p>
          <p className="text-sm leading-relaxed text-zinc-400">{t("landingBlurb")}</p>
          <button
            type="button"
            onClick={handleEnter}
            disabled={leaving}
            className="rounded-xl bg-cyan-600 px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-900/30 transition hover:bg-cyan-500"
          >
            {t("landingEnter")}
          </button>
        </div>
      </div>

      <TermsConsentCard
        open={consentOpen}
        onAccept={() => {
          setConsentOpen(false);
          onConsent?.();
          proceed();
        }}
        onDecline={() => setConsentOpen(false)}
      />
    </div>
  );
}
