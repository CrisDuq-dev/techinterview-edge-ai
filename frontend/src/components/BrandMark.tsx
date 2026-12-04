import { Zap } from "lucide-react";

interface Props {
  size?: "sm" | "md" | "lg" | "xl";
  spin?: boolean;
  /** Segundos por vuelta cuando gira (más alto = más suave). */
  spinSeconds?: number;
  className?: string;
}

const SIZES = {
  sm: { box: "h-10 w-10", icon: 18 },
  md: { box: "h-14 w-14", icon: 26 },
  lg: { box: "h-20 w-20", icon: 36 },
  xl: { box: "h-28 w-28", icon: 52 },
} as const;

/** Logo del sistema (rayo) con opción de giro suave. */
export function BrandMark({ size = "md", spin = false, spinSeconds = 3.5, className = "" }: Props) {
  const s = SIZES[size];
  return (
    <div
      className={`flex ${s.box} items-center justify-center rounded-2xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-400 shadow-[0_0_40px_rgba(34,211,238,0.15)] ${
        spin ? "animate-spin" : ""
      } ${className}`}
      style={spin ? { animationDuration: `${spinSeconds}s` } : undefined}
      aria-hidden
    >
      <Zap size={s.icon} strokeWidth={2.25} />
    </div>
  );
}
