import { useEffect, useRef, useState } from "react";
import { Building2, ChevronDown, LayoutDashboard, LogOut, Play, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n/I18nContext";
import { Avatar } from "./Avatar";
import { setAnimationsEnabled, useAnimationsEnabled } from "../lib/motion";

interface Props {
  onOpenControl: () => void;
  onNewInterview: () => void;
  onSecurity: () => void;
  onSignOut: () => void;
}

/** Botón de la cuenta en la barra superior, con su menú desplegable. */
export function UserMenu({ onOpenControl, onNewInterview, onSecurity, onSignOut }: Props) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const animationsOn = useAnimationsEnabled();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  const item =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user.display_name}
        className={`flex h-9 items-center gap-2 rounded-lg border bg-zinc-900/80 py-1.5 pl-1.5 pr-2.5 transition hover:border-cyan-600 ${
          open ? "border-cyan-500" : "border-zinc-700"
        }`}
      >
        <Avatar name={user.display_name} size={24} />
        <span className="hidden max-w-[9rem] truncate text-sm text-zinc-200 sm:block">
          {user.display_name}
        </span>
        <ChevronDown
          size={14}
          className={`text-zinc-500 transition-transform ${open ? "rotate-180 text-cyan-400" : ""}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="tie-pop-in absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-zinc-700 bg-zinc-900 p-1.5 shadow-2xl shadow-black/60"
        >
          <div className="mb-1 border-b border-zinc-800 px-3 pb-2.5 pt-1.5">
            <p className="truncate text-sm font-medium text-zinc-100">{user.display_name}</p>
            <p className="truncate text-xs text-zinc-500">@{user.username}</p>
            <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-zinc-400">
              <Building2 size={12} className="shrink-0 text-cyan-400" />
              {user.company ?? t("authNoCompany")}
              <span className="rounded-full border border-cyan-500/30 px-1.5 py-px text-[10px] text-cyan-300">
                {user.role === "interviewer" ? t("roleInterviewer") : t("rolePractice")}
              </span>
            </p>
          </div>

          {user.role === "interviewer" && (
            <button role="menuitem" type="button" onClick={pick(onOpenControl)} className={item}>
              <LayoutDashboard size={15} className="text-cyan-400" />
              {t("menuControlCenter")}
            </button>
          )}
          <button role="menuitem" type="button" onClick={pick(onNewInterview)} className={item}>
            <Play size={15} className="text-cyan-400" />
            {t("menuNewInterview")}
          </button>
          <button role="menuitem" type="button" onClick={pick(onSecurity)} className={item}>
            <ShieldCheck size={15} className="text-cyan-400" />
            {t("menuSecurity")}
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={pick(() => setAnimationsEnabled(!animationsOn))}
            className={item}
          >
            <Sparkles size={15} className={animationsOn ? "text-cyan-400" : "text-zinc-500"} />
            {animationsOn ? t("menuAnimationsOff") : t("menuAnimationsOn")}
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={pick(onSignOut)}
            className={`${item} mt-1 border-t border-zinc-800 pt-3 hover:text-rose-300`}
          >
            <LogOut size={15} className="text-rose-400" />
            {t("menuSignOut")}
          </button>
        </div>
      )}
    </div>
  );
}
