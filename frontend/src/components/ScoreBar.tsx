interface ScoreBarProps {
  label: string;
  score: number;
  max?: number;
}

function scoreColor(score: number): string {
  if (score >= 8) return "bg-emerald-400";
  if (score >= 6) return "bg-cyan-400";
  if (score >= 4) return "bg-amber-400";
  return "bg-rose-400";
}

export function ScoreBar({ label, score, max = 10 }: ScoreBarProps) {
  const pct = Math.min(100, Math.max(0, (score / max) * 100));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-zinc-400">{label}</span>
        <span className="font-mono font-semibold text-zinc-100">
          {score.toFixed(1)}
        </span>
      </div>
      <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${scoreColor(score)}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
