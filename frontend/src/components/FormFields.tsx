import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";

const inputClass =
  "w-full rounded-lg border bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "className"> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  /** Elemento al lado de la etiqueta (por ejemplo, el botón "Sin empresa"). */
  action?: ReactNode;
}

export function TextField({ label, hint, error, action, id, ...rest }: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={fieldId} className="text-sm text-zinc-400">
          {label}
        </label>
        {action}
      </div>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputClass} ${
          error ? "border-rose-500/70 focus:border-rose-500" : "border-zinc-700 focus:border-cyan-500"
        }`}
        {...rest}
      />
      {error ? (
        <p id={`${fieldId}-error`} className="text-xs text-rose-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Campo de contraseña con botón para mostrar/ocultar lo escrito. */
export function PasswordField(props: Omit<FieldProps, "type" | "action">) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const fieldId = props.id ?? autoId;
  const { label, hint, error, id: _id, ...rest } = props;
  void _id;

  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="text-sm text-zinc-400">
        {label}
      </label>
      <div className="relative">
        <input
          id={fieldId}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          /* Oculta el ojo nativo de Edge/IE para no duplicar el nuestro */
          className={`${inputClass} pr-10 ${
            error ? "border-rose-500/70 focus:border-rose-500" : "border-zinc-700 focus:border-cyan-500"
          } [&::-ms-reveal]:hidden [&::-ms-clear]:hidden`}
          {...rest}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t("authHidePassword") : t("authShowPassword")}
          title={visible ? t("authHidePassword") : t("authShowPassword")}
          className="absolute inset-y-0 right-0 z-10 flex w-10 items-center justify-center rounded-r-lg text-zinc-400 transition hover:text-cyan-400 focus-visible:text-cyan-400 focus-visible:outline-none"
        >
          {visible ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
        </button>
      </div>
      {error ? (
        <p id={`${fieldId}-error`} className="text-xs text-rose-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
