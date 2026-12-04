import { Loader2, AlertTriangle } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import type { TranslationStatus } from "../i18n/useContentTranslator";

interface Props {
  status: TranslationStatus;
  onRetry: () => void;
}

/** Aviso discreto mientras se traduce el contenido de la IA (o si la traducción falla). */
export function TranslationNotice({ status, onRetry }: Props) {
  const { t } = useI18n();

  if (status === "loading") {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-3 py-2 text-xs text-cyan-300"
      >
        <Loader2 size={14} className="animate-spin" />
        {t("translating")}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-300"
      >
        <AlertTriangle size={14} />
        <span>{t("translationFailed")}</span>
        <button type="button" onClick={onRetry} className="ml-auto underline hover:text-amber-200">
          {t("retry")}
        </button>
      </div>
    );
  }

  return null;
}
