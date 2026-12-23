export function ProgressBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="mt-2 text-xs text-slate-300">
      {label}… {Math.round(value * 100)}%
      <div className="mt-1 h-1.5 rounded-full bg-white/10">
        <div className="h-full rounded-full bg-sky-400" style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  );
}
