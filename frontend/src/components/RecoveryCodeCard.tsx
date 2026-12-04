import { useState } from "react";
import { Check, Copy, Download, KeyRound } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";

interface Props {
  code: string;
  username: string;
  onDone: () => void;
}

/** Muestra el código de recuperación UNA vez y no deja continuar hasta confirmar que se guardó. */
export function RecoveryCodeCard({ code, username, onDone }: Props) {
  const { t, lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* si el navegador no deja copiar, el código está seleccionable en pantalla */
    }
  };

  const download = () => {
    const text =
      lang === "es"
        ? `TechInterview Edge AI - Código de recuperación\n\nUsuario: ${username}\nCódigo: ${code}\n\nGuárdalo en un lugar seguro. Sirve para restablecer tu contraseña si la olvidas.\nCada vez que lo uses se genera uno nuevo.\n`
        : `TechInterview Edge AI - Recovery code\n\nUsername: ${username}\nCode: ${code}\n\nKeep it somewhere safe. It resets your password if you forget it.\nA new one is generated each time you use it.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `recovery-code-${username}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-400">
          <KeyRound size={20} />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-zinc-100">{t("authSaveCodeTitle")}</h3>
          <p className="text-sm leading-relaxed text-zinc-400">{t("authSaveCodeBody")}</p>
        </div>
      </div>

      <div
        data-testid="recovery-code"
        className="select-all rounded-xl border border-cyan-500/30 bg-zinc-950 px-4 py-4 text-center font-mono text-lg tracking-widest text-cyan-300 sm:text-xl"
      >
        {code}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={copy}
          className="flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-200 transition hover:bg-zinc-700"
        >
          {copied ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
          {copied ? t("authCopied") : t("authCopy")}
        </button>
        <button
          type="button"
          onClick={download}
          className="flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-200 transition hover:bg-zinc-700"
        >
          <Download size={15} />
          {t("authDownload")}
        </button>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-zinc-300">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-cyan-500"
        />
        {t("authSavedCheck")}
      </label>

      <button
        type="button"
        onClick={onDone}
        disabled={!saved}
        className="w-full rounded-lg bg-cyan-600 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {t("authContinue")}
      </button>
    </div>
  );
}
