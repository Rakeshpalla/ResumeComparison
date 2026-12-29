"use client";

import { Fragment, useState } from "react";
import type { RankedCandidate } from "./types";

type Tone = "ok" | "warn" | "bad";
const TONE: Record<Tone, string> = { ok: "text-ok", warn: "text-warn", bad: "text-bad" };

export function candidateName(filename: string) {
  return filename.replace(/\.(pdf|docx)$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim() || filename;
}

/** One word for the result. A resume that doesn't match the job is never called strong. */
function resultLabel(total: number, hasJob: boolean, fit: number): { label: string; tone: Tone } {
  if (hasJob && fit < 20) return { label: "Off-target", tone: "bad" };
  if (hasJob && fit < 40) return { label: "Partial match", tone: "warn" };
  if (total >= 27) return { label: "Strong", tone: "ok" };
  if (total >= 23) return { label: "Good", tone: "ok" };
  if (total >= 18) return { label: "Fair", tone: "warn" };
  if (total >= 13) return { label: "Weak", tone: "bad" };
  return { label: "Very weak", tone: "bad" };
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function mainGap(c: RankedCandidate): string {
  if (c.missingKeywords[0]) return capitalise(c.missingKeywords[0]);
  const lowest = c.dimensions.reduce<RankedCandidate["dimensions"][number] | null>(
    (low, d) => (d.score < 5 && (!low || d.score < low.score) ? d : low),
    null
  );
  return lowest ? `${lowest.dimension} (${lowest.score} of 5)` : "None listed";
}

const RISK_TONE: Record<string, Tone> = { High: "bad", Medium: "warn", Low: "ok" };

function List({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="mt-2 text-muted">{empty}</p>;
  return (
    <ul className="mt-2 list-disc space-y-1.5 pl-5">
      {items.map((item, i) => (
        <li key={`${i}-${item}`}>{capitalise(item)}</li>
      ))}
    </ul>
  );
}

function CandidateDetail({ c, hasJob, aiPowered }: { c: RankedCandidate; hasJob: boolean; aiPowered: boolean }) {
  const noJob = "Add a job description to see this.";
  return (
    <div className="space-y-9 pb-10 pt-4 md:pl-12">
      <p className="break-all text-[15px] text-muted">File: {c.filename}</p>

      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <section>
          <h3 className="text-lg font-bold">Strengths</h3>
          <p className="text-[15px] text-muted">Shown on the resume</p>
          <List items={c.matchedKeywords} empty={hasJob ? "No job requirements were found on the resume." : noJob} />
        </section>
        <section>
          <h3 className="text-lg font-bold">Gaps</h3>
          <p className="text-[15px] text-muted">Not shown on the resume. The person may still have them.</p>
          <List items={c.missingKeywords} empty={hasJob ? "None listed." : noJob} />
          {c.risks.length > 0 && (
            <>
              <h4 className="mt-5 font-bold">Check these</h4>
              <ul className="mt-2 space-y-3">
                {c.risks.map((r, i) => (
                  <li key={`${i}-${r.riskType}`}>
                    <span className="font-semibold">{r.riskType}</span>{" "}
                    <span className={`text-[15px] font-semibold ${TONE[RISK_TONE[r.level] ?? "warn"]}`}>{r.level} risk</span>
                    {r.bullets.map((b, j) => (
                      <p key={j} className="text-ink-soft">{b}</p>
                    ))}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section>
        <h3 className="text-lg font-bold">Reasons for the score</h3>
        <dl className="mt-3 border-t border-rule">
          {c.dimensions.map((d) => (
            <div key={d.dimension} className="grid gap-x-8 gap-y-2 border-b border-rule py-4 md:grid-cols-[200px_1fr]">
              <dt className="flex items-baseline justify-between gap-3 font-semibold md:block">
                {d.dimension}
                <span className="whitespace-nowrap tabular-nums md:block">
                  {d.score}
                  <span className="font-normal text-muted"> of 5</span>
                </span>
              </dt>
              <dd className="min-w-0 space-y-2 pr-2">
                {d.scoreReason && <p>{d.scoreReason}</p>}
                {d.evidenceSnippet &&
                  (d.evidenceInResume ? (
                    <p className="leading-[1.75]">
                      <span className="sr-only">From the resume: </span>
                      <mark className="marked">{d.evidenceSnippet}</mark>
                    </p>
                  ) : (
                    <p className="text-ink-soft">
                      <span className="font-semibold">{aiPowered ? "AI summary:" : "Not a direct quote:"}</span> {d.evidenceSnippet}
                    </p>
                  ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <section>
          <h3 className="text-lg font-bold">Ask in the interview</h3>
          <List items={c.interviewKit.verifyQuestions} empty="No questions returned." />
        </section>
        <section>
          <h3 className="text-lg font-bold">Ask to see</h3>
          <List items={c.interviewKit.proofRequests} empty="Nothing returned." />
        </section>
      </div>
    </div>
  );
}

export function RankedTable({ ranked, hasJob, aiPowered }: { ranked: RankedCandidate[]; hasJob: boolean; aiPowered: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const columns = hasJob ? 6 : 5;

  return (
    <table className="w-full table-fixed border-t-2 border-ink text-left">
      <caption className="sr-only">Candidates in ranked order. Select a name to see the reasons.</caption>
      {/* Fixed widths, so the two columns hidden on phones don't take space from the names. */}
      <colgroup>
        <col className="w-7 md:w-12" />
        <col />
        {hasJob && <col className="w-[58px] md:w-24" />}
        <col className="w-[66px] md:w-24" />
        <col className="w-px md:w-[30%]" />
        <col className="w-px md:w-32" />
      </colgroup>
      <thead>
        <tr className="border-b border-rule text-[15px] text-muted">
          <th scope="col" className="w-7 py-2.5 font-medium md:w-12">#</th>
          <th scope="col" className="py-2.5 pr-3 font-medium">Candidate</th>
          {hasJob && <th scope="col" className="w-[58px] py-2.5 text-right font-medium md:w-24">Job fit</th>}
          <th scope="col" className="w-[66px] py-2.5 text-right font-medium md:w-24">Score</th>
          <th scope="col" className="hidden w-[30%] py-2.5 pl-8 font-medium md:table-cell">Main gap</th>
          <th scope="col" className="hidden w-32 py-2.5 pl-4 font-medium md:table-cell">Result</th>
        </tr>
      </thead>
      <tbody>
        {ranked.map((c) => {
          const open = openId === c.id;
          const result = resultLabel(c.total, hasJob, c.contextFitPercent);
          const detailId = `candidate-${c.id}`;
          return (
            <Fragment key={c.id}>
              <tr className={`align-top ${open ? "" : "border-b border-rule"}`}>
                <td className="py-4 tabular-nums text-muted">{c.rank}</td>
                <td className="py-4 pr-3">
                  <button
                    type="button"
                    className="block w-full text-left"
                    aria-expanded={open}
                    aria-controls={open ? detailId : undefined}
                    onClick={() => setOpenId(open ? null : c.id)}
                  >
                    <span className="block break-words text-lg font-bold leading-snug underline decoration-field underline-offset-4">
                      {candidateName(c.filename)}
                    </span>
                    <span className="mt-1 block text-[15px] text-muted">{open ? "Hide reasons" : "Show reasons"}</span>
                  </button>
                  <div className="mt-2 text-[15px] md:hidden">
                    <span className={`font-semibold ${TONE[result.tone]}`}>{result.label}</span>
                    <span className="block break-words text-muted">Gap: {mainGap(c)}</span>
                  </div>
                </td>
                {hasJob && <td className="py-4 text-right text-lg font-semibold tabular-nums">{c.contextFitPercent}%</td>}
                <td className="whitespace-nowrap py-4 text-right text-lg font-semibold tabular-nums">
                  {c.total}
                  <span className="text-[15px] font-normal text-muted">/30</span>
                </td>
                <td className="hidden break-words py-4 pl-8 text-ink-soft md:table-cell">{mainGap(c)}</td>
                <td className={`hidden py-4 pl-4 font-semibold md:table-cell ${TONE[result.tone]}`}>{result.label}</td>
              </tr>
              {open && (
                <tr id={detailId} className="border-b border-ink">
                  <td colSpan={columns}>
                    <CandidateDetail c={c} hasJob={hasJob} aiPowered={aiPowered} />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
