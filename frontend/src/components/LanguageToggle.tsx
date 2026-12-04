import { Languages } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";

export function LanguageToggle() {
  const { lang, setLang, t } = useI18n();

  return (
    <button
      type="button"
      onClick={() => setLang(lang === "es" ? "en" : "es")}
      className="flex h-9 items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900/80 px-3 py-1.5 text-sm text-zinc-300 transition hover:border-cyan-600 hover:text-cyan-400"
      title={t("switchLanguage")}
    >
      <Languages className="h-4 w-4" />
      <span className="font-medium uppercase tracking-wide">
        {lang === "es" ? "ES" : "EN"}
      </span>
    </button>
  );
}