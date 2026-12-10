import { useEffect, useRef, useState } from "react";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { getLegalCopy } from "../lib/legalContent";
import { useFocusTrap } from "../lib/useFocusTrap";

interface Props {
  open: boolean;
  /** true = solo lectura (se abre desde el enlace "Términos y privacidad"). */
  readOnly?: boolean;
  onAccept: () => void;
  /** Al pulsar "No acepto" (o "Cerrar" en solo lectura). */
  onDecline: () => void;
}

/** Tarjeta de Términos y Condiciones + autorización de tratamiento de datos (Ley 1581 de 2012). */
export function TermsConsentCard({ open, readOnly = false, onAccept, onDecline }: Props) {
  const { lang } = useI18n();
  const copy = getLegalCopy(lang);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [terms, setTerms] = useState(false);
  const [data, setData] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (!open) return;
    setTerms(false);
    setData(false);
    setDeclined(false);
    setOpenIdx(null);
  }, [open]);

  if (!open) return null;

  const canAccept = terms && data;

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="terms-title"
        className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950 shadow-2xl shadow-cyan-950/30"
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-600 via-cyan-300 to-cyan-600" />

        {/* Encabezado */}
        <div className="flex items-start gap-3 px-5 pb-3 pt-6 sm:px-7">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
            <ShieldCheck size={22} />
          </span>
          <div className="min-w-0 space-y-1.5">
            <h2 id="terms-title" className="text-lg font-semibold leading-snug text-zinc-100">
              {copy.title}
            </h2>
            <p className="text-sm leading-relaxed text-zinc-400">{copy.intro}</p>
            <p className="text-xs text-zinc-600">{copy.versionLabel}</p>
          </div>
        </div>

        {/* Secciones desplegables (con scroll) */}
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-2 sm:px-7">
          {copy.sections.map((section, i) => {
            const isOpen = openIdx === i;
            return (
              <div key={section.title} className="rounded-lg border border-zinc-800 bg-zinc-900/60">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm font-medium text-zinc-200 transition hover:text-cyan-300"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-zinc-500 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen && (
                  <div className="space-y-2 px-4 pb-3.5 text-[13px] leading-relaxed text-zinc-400">
                    {section.bullets && (
                      <ul className="list-disc space-y-1 pl-5">
                        {section.bullets.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    )}
                    {section.paragraphs?.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Aceptación */}
        <div className="space-y-3 border-t border-zinc-800 bg-zinc-950/60 px-5 py-4 sm:px-7">
          {!readOnly && (
            <div className="space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-zinc-300">
                <input
                  type="checkbox"
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
                />
                <span>{copy.checkTerms}</span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-zinc-300">
                <input
                  type="checkbox"
                  checked={data}
                  onChange={(e) => setData(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
                />
                <span>{copy.checkData}</span>
              </label>
              {declined && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                  {copy.declinedNote}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                if (readOnly) onDecline();
                else {
                  setDeclined(true);
                  onDecline();
                }
              }}
              className="whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-800/60 px-5 py-2.5 text-sm font-medium text-zinc-300 transition hover:border-rose-500 hover:bg-rose-500/10 hover:text-rose-400"
            >
              {readOnly ? copy.readOnlyClose : copy.decline}
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={onAccept}
                disabled={!canAccept}
                className="whitespace-nowrap rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-cyan-950/40 transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-cyan-600"
              >
                {copy.accept}
              </button>
            )}
          </div>
          {!readOnly && <p className="text-center text-[11px] text-zinc-600">{copy.footnote}</p>}
        </div>
      </div>
    </div>
  );
}
