/**
 * Shown immediately while the compare page mounts (Next.js Suspense fallback).
 * Matches the in-page AIAnalysisLoader visual so users see continuous AI
 * progress with no blank gap between navigation and data load.
 */
export default function CompareLoading() {
  return (
    <div className="relative mx-auto flex max-w-7xl flex-col gap-6 px-6 py-10">
      <div className="relative overflow-hidden rounded-2xl border border-indigo-200/60 bg-gradient-to-br from-white via-indigo-50/40 to-purple-50/30 p-8 shadow-soft">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-indigo-300/20 blur-[80px] animate-pulse" aria-hidden />
        <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-purple-300/20 blur-[80px] animate-pulse" aria-hidden style={{ animationDelay: "0.7s" }} />

        <div className="relative">
          <div className="mb-6 flex items-center gap-3">
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/40">
                <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z" />
                </svg>
              </div>
              <div className="absolute -inset-1 rounded-2xl bg-gradient-to-br from-indigo-400 to-purple-500 opacity-40 blur animate-pulse" aria-hidden />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">AI Analysis in progress</div>
              <div className="text-lg font-bold text-slate-900">Preparing your dashboard…</div>
            </div>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-white/70 p-5 backdrop-blur-sm">
            <div className="flex items-start gap-4">
              <div className="text-3xl" aria-hidden>📄</div>
              <div className="flex-1">
                <div className="text-base font-bold text-slate-900">Reading resumes</div>
                <div className="mt-1 text-sm text-slate-600">Loading candidate data…</div>
              </div>
              <div className="relative flex h-6 w-6 items-center justify-center">
                <div className="h-2.5 w-2.5 animate-ping rounded-full bg-indigo-500" />
                <div className="absolute h-2.5 w-2.5 rounded-full bg-indigo-500" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
