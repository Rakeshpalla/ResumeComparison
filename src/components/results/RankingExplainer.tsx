import type { ReactNode } from "react";
import { JOB_BANDS, JOB_POINTS, STATUS_LABEL, STRENGTH_BANDS, STRENGTH_POINTS, jobParts, type Tone } from "../../lib/overallScore";
import type { RankedCandidate } from "./types";

const TONE: Record<Tone, string> = { ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad" };
const STRENGTHS = ["Role fit", "Scope and seniority", "Evidence and metrics", "Ownership and leadership", "Clarity and structure", "Risk signals (5 means few concerns)"];
const COLOURS = ["bg-pine text-white", "bg-mark text-ink", "bg-[#BFE3D2] text-pine"];

const ABOUT: Record<string, string> = {
  "Must-haves": "Shared equally between the must-haves on the checklist. They always carry the most job points.",
  "Nice-to-haves": "Shared equally between everything else on the checklist.",
  "Job requirements": "How much of what the job asks for is shown in the resume."
};

function Row({ pill, tone, children }: { pill: string; tone: Tone; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-rule py-2.5">
      <dt><span className={`pill ${TONE[tone]}`}>{pill}</span></dt>
      <dd className="whitespace-nowrap text-right tabular-nums">{children}</dd>
    </div>
  );
}

/** Explains the score with the points this batch really used. */
export function RankingExplainer({ ranked, hasJob, aiPowered }: { ranked: RankedCandidate[]; hasJob: boolean; aiPowered: boolean }) {
  const requirements = ranked.find((c) => c.requirements?.length)?.requirements;
  const parts = [
    ...(!hasJob ? [] : requirements ? jobParts(requirements) : [{ name: "Job requirements", of: JOB_POINTS }]),
    { name: "Resume strength", of: STRENGTH_POINTS }
  ];
  const total = hasJob ? JOB_POINTS + STRENGTH_POINTS : STRENGTH_POINTS;
  const bands = hasJob ? JOB_BANDS : STRENGTH_BANDS;
  // Resume strength keeps the same colour whichever parts come before it.
  const colour = (i: number) => COLOURS[i === parts.length - 1 ? 2 : i];

  return (
    <details className="group mt-8 rounded-2xl bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-5 md:px-8 [&::-webkit-details-marker]:hidden">
        <h2 className="subheading">How the ranking works</h2>
        <svg viewBox="0 0 20 20" aria-hidden="true" className="h-5 w-5 shrink-0 text-pine transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 7.5 5 5 5-5" />
        </svg>
      </summary>

      <div className="px-5 pb-7 md:px-8 md:pb-9">
        <p className="max-w-[68ch] text-muted">
          {hasJob
            ? `Every resume is scored out of ${total} against ${requirements ? "the checklist you approved" : "the same job description"}.`
            : `Without a job description, each resume is scored out of ${total} on its own strength.`}
        </p>

        <div aria-hidden="true" className="mt-5 flex gap-1 overflow-hidden rounded-[10px]">
          {parts.map((p, i) => (
            <div key={p.name} className={`flex h-12 items-center px-3 text-xl font-bold tabular-nums md:px-4 ${colour(i)}`} style={{ flex: `${p.of} 0 0` }}>{p.of}</div>
          ))}
        </div>

        <dl className={`mt-5 grid gap-x-7 lg:gap-x-10 gap-y-6 ${parts.length === 3 ? "md:grid-cols-3" : parts.length === 2 ? "md:grid-cols-2" : ""}`}>
          {parts.map((p, i) => (
            <div key={p.name}>
              <dt className="flex items-start gap-2.5 font-bold text-pine">
                <span aria-hidden="true" className={`mt-[5px] h-3.5 w-3.5 shrink-0 rounded-[4px] ${colour(i)}`} />
                {p.name}, {p.of} points
              </dt>
              <dd className="mt-1.5">
                {ABOUT[p.name] ?? (
                  <>
                    Up to 5 points for each of these:
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5 marker:text-brand">
                      {STRENGTHS.map((s) => <li key={s}>{s}</li>)}
                    </ul>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>

        <div className={`mt-9 grid gap-x-7 lg:gap-x-10 gap-y-8 ${requirements ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          {requirements && (
            <section>
              <h3 className="font-bold text-pine">Points per requirement</h3>
              <dl className="mt-3">
                <Row pill={STATUS_LABEL.met} tone="ok">Full</Row>
                <Row pill={STATUS_LABEL.partly} tone="warn">Half</Row>
                <Row pill={STATUS_LABEL.missing} tone="bad">None</Row>
              </dl>
            </section>
          )}
          <section>
            <h3 className="font-bold text-pine">What the score means</h3>
            <dl className="mt-3">
              {bands.map((b, i) => (
                <Row key={b.label} pill={b.label} tone={b.tone}>{b.from} to {i === 0 ? total : bands[i - 1].from - 1}</Row>
              ))}
            </dl>
          </section>
          <section>
            <h3 className="font-bold text-pine">How to check the evidence</h3>
            <dl className="mt-3">
              <div className="border-t border-rule py-2.5">
                <dt><mark className="marked">Highlighted text</mark></dt>
                <dd className="mt-1">Copied word for word from the resume.</dd>
              </div>
              <div className="border-t border-rule py-2.5">
                <dt className="font-semibold text-muted">{aiPowered ? "AI summary" : "Not a direct quote"}</dt>
                <dd className="mt-1">{aiPowered ? "The AI's own words. Check them against the resume." : "Our summary. Check it against the resume."}</dd>
              </div>
            </dl>
          </section>
        </div>

        <p className="mt-7 border-t border-rule pt-5 text-[0.9375rem] text-muted">
          The highest score comes first, and equal scores share a rank.{" "}
          {aiPowered
            ? "If the AI is ever unavailable, simpler fixed rules do the scoring and a notice says so."
            : "The AI wasn't available for this batch, so simpler fixed rules did the scoring."}
        </p>
      </div>
    </details>
  );
}
