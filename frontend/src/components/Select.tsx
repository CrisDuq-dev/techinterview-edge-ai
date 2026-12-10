import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption<T extends string | number | null> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface Props<T extends string | number | null> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  /** Texto para lectores de pantalla (el nombre del campo). */
  ariaLabel: string;
}

const OPTION_HEIGHT = 40;

/**
 * Lista desplegable propia (reemplaza al <select> del navegador).
 * - Teclado: ↑ ↓ Inicio Fin, Enter/Espacio para elegir, Esc para cerrar.
 * - Se cierra al hacer clic fuera.
 * - Se abre hacia arriba si no hay espacio debajo.
 */
export function Select<T extends string | number | null>({
  value,
  options,
  onChange,
  ariaLabel,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [dropUp, setDropUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selected = options[selectedIndex];

  const openMenu = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const needed = options.length * OPTION_HEIGHT + 16;
      setDropUp(window.innerHeight - rect.bottom < needed && rect.top > needed);
    }
    setActive(selectedIndex);
    setOpen(true);
  };

  const choose = (index: number) => {
    onChange(options[index].value);
    setOpen(false);
    buttonRef.current?.focus();
  };

  // Cierra al hacer clic fuera
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp": {
        e.preventDefault();
        if (!open) return openMenu();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setActive((i) => (i + step + options.length) % options.length);
        break;
      }
      case "Home":
        if (open) {
          e.preventDefault();
          setActive(0);
        }
        break;
      case "End":
        if (open) {
          e.preventDefault();
          setActive(options.length - 1);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (open) choose(active);
        else openMenu();
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          setOpen(false);
        }
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-zinc-950 px-3 py-2 text-sm text-zinc-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/40 ${
          open ? "border-cyan-500" : "border-zinc-700 hover:border-zinc-500"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected.icon && <span className="shrink-0 text-cyan-400">{selected.icon}</span>}
          <span className="truncate">{selected.label}</span>
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-zinc-500 transition-transform ${open ? "rotate-180 text-cyan-400" : ""}`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className={`tie-pop-in absolute right-0 z-30 w-max min-w-full max-w-[calc(100vw-2rem)] max-w-[85vw] space-y-0.5 rounded-xl border border-zinc-700 bg-zinc-900 p-1 shadow-2xl shadow-black/60 ${
            dropUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
        >
          {options.map((o, i) => {
            const isSelected = i === selectedIndex;
            return (
              <li
                key={String(o.value)}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={isSelected}
                // mousedown evita que el botón pierda el foco antes del clic
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                  i === active ? "bg-zinc-800" : ""
                } ${isSelected ? "text-cyan-300" : "text-zinc-300"}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {o.icon && (
                    <span className={isSelected ? "text-cyan-400" : "text-zinc-500"}>
                      {o.icon}
                    </span>
                  )}
                  <span className="truncate">{o.label}</span>
                </span>
                {isSelected && <Check size={14} className="shrink-0 text-cyan-400" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
