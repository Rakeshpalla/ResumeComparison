export type Stage = "loading" | "reading" | "scoring";

/** Shows only what the server has confirmed. There is no percentage because the server doesn't report one. */
export function Progress({ stage, count }: { stage: Stage; count?: number }) {
  const resumes = count ? `${count} resumes` : "resumes";
  const steps = [
    { label: count ? `${count} resumes uploaded` : "Finding your resumes", state: stage === "loading" ? "Working" : "Done" },
    { label: `Reading the text in ${resumes}`, state: stage === "loading" ? "Waiting" : stage === "reading" ? "Working" : "Done" },
    { label: `Scoring ${resumes}`, state: stage === "scoring" ? "Working" : "Waiting" }
  ];
  return (
    <section role="status" aria-live="polite" className="max-w-[640px]">
      <h1 className="title">
        {stage === "scoring" ? `Scoring ${resumes}` : stage === "reading" ? `Reading ${resumes}` : "Loading your results"}
      </h1>
      <p className="mt-2 text-muted">Usually under a minute. Keep this page open.</p>
      <ol className="mt-7 rounded-2xl bg-white px-5 md:px-7">
        {steps.map((s) => (
          <li key={s.label} className="flex items-baseline justify-between gap-4 border-b border-rule py-5 last:border-0">
            <span className={s.state === "Waiting" ? "text-muted" : "font-semibold"}>{s.label}</span>
            <span className={`pill shrink-0 ${s.state === "Done" ? "bg-ok-soft text-ok" : s.state === "Working" ? "animate-pulse bg-warn-soft text-warn" : "bg-sand text-muted"}`}>
              {s.state}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
