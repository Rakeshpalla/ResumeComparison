import { RankingAnimation } from "./RankingAnimation";

export type Stage = "loading" | "reading" | "checklist" | "scoring";
export type Scored = { done: number; total: number; minutesLeft: number | null };

/** Shows only what the server has confirmed: the count goes up when scores are saved. */
export function Progress({ stage, count, scored }: { stage: Stage; count?: number; scored?: Scored | null }) {
  const resumes = count ? `${count} resumes` : "resumes";
  const steps = [
    { label: count ? `${count} resumes uploaded` : "Finding your resumes", state: stage === "loading" ? "Working" : "Done" },
    { label: `Reading the text in ${resumes}`, state: stage === "loading" ? "Waiting" : stage === "reading" ? "Working" : "Done" },
    ...(stage === "checklist" ? [{ label: "Making a checklist from the job description", state: "Working" }] : []),
    { label: `Scoring ${resumes}`, state: stage === "scoring" ? "Working" : "Waiting" }
  ];
  const bar = stage === "scoring" && scored && scored.total > 0 ? scored : null;
  const left = !bar?.minutesLeft ? null : bar.minutesLeft <= 1 ? "About a minute left." : `About ${bar.minutesLeft} minutes left.`;
  return (
    <section className="grid max-w-[640px] items-start gap-9 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)] lg:gap-14">
      <div>
        <p role="status" className="sr-only">
          {stage === "scoring" ? `Scoring ${resumes}` : stage === "checklist" ? "Reading the job description" : stage === "reading" ? `Reading ${resumes}` : "Loading your results"}
        </p>
        <h1 className="title tabular-nums">
          {bar
            ? `Scored ${bar.done} of ${bar.total} resumes`
            : stage === "scoring"
              ? `Scoring ${resumes}`
              : stage === "checklist"
                ? "Reading the job description"
                : stage === "reading"
                  ? `Reading ${resumes}`
                  : "Loading your results"}
        </h1>
        {bar && (
          <div
            role="progressbar"
            aria-label="Resumes scored"
            aria-valuemin={0}
            aria-valuemax={bar.total}
            aria-valuenow={bar.done}
            className="mt-5 h-3 overflow-hidden rounded-full bg-sand-dark"
          >
            <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(bar.done / bar.total) * 100}%` }} />
          </div>
        )}
        <p className="mt-3 text-muted">
          {left ? `${left} ` : ""}
          {bar ? "Scores are saved as they arrive. If this page closes, open it again to carry on." : "Keep this page open."}
        </p>
        <ol className="mt-7 rounded-2xl bg-white px-5 md:px-7">
          {steps.map((s) => (
            <li key={s.label} className="flex items-baseline justify-between gap-4 border-b border-rule py-5 last:border-0">
              <span className={s.state === "Waiting" ? "text-muted" : "font-semibold"}>{s.label}</span>
              <span className={`pill shrink-0 ${s.state === "Done" ? "bg-ok-soft text-ok" : s.state === "Working" ? "bg-warn-soft text-warn" : "bg-sand text-muted"}`}>
                {s.state}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <RankingAnimation />
    </section>
  );
}
