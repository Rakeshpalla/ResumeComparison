"use client";

export function ProgressBar({ step, total }: { step: number; total: number }) {
  const percent = total > 0 ? Math.round((step / total) * 100) : 0;
  return (
    <div className="w-full" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={total} aria-label={`Step ${step} of ${total}`}>
      <div className="mb-2 flex justify-between text-sm font-medium text-slate-500">
        <span>Step {step} of {total}</span>
        <span>{percent}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/90">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-indigo-600 shadow-[0_0_12px_rgba(99,102,241,0.35)] transition-all duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
