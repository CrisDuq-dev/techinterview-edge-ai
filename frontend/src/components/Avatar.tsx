/** Círculo con las iniciales de la persona ("Laura Gómez" → "LG"). */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const second = parts.length > 1 ? (parts[1][0] ?? "") : "";
  return (first + second).toUpperCase();
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.38) }}
      className="flex shrink-0 select-none items-center justify-center rounded-full bg-cyan-500/15 font-semibold text-cyan-300 ring-1 ring-cyan-500/40"
    >
      {initialsOf(name)}
    </div>
  );
}
