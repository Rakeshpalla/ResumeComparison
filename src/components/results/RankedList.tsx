"use client";

import { useState } from "react";
import type { RankedCandidate } from "./types";

type Tone = "ok" | "warn" | "bad";
const TONE: Record<Tone, string> = { ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad" };
const AVATARS = ["bg-[#BFE3D2] text-[#0B4A39]", "bg-[#FFD9A8] text-[#6B3F00]", "bg-[#F9C4B6] text-[#7C2413]", "bg-[#C9DDF2] text-[#1E4468]"];

export function candidateName(filename: string) {
  return filename.replace(/\.(pdf|docx)$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim() || filename;
}

function initials(name: string) {
  const words = name.split(" ").filter(Boolean);
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return ((words[0]?.[0] ?? "") + last).toUpperCase();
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

function Items({ items, empty, found }: { items: string[]; empty: string; found: boolean }) {
  if (items.length === 0) return <p className="mt-3 text-muted">{empty}</p>;
  return (
    <ul className="mt-3 space-y-2.5">
      {items.map((item, i) => (
        <li key={`${i}-${item}`} className="flex gap-3">
          <svg viewBox="0 0 16 16" aria-hidden="true" className={`mt-1 h-4 w-4 shrink-0 ${found ? "text-ok" : "text-bad"}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d={found ? "M2.5 8.5 6.2 12 13.5 4" : "M3 8h10"} />
          </svg>
          <span className="min-w-0 break-words">{capitalise(item)}</span>
        </li>
      ))}
    </ul>
  );
}

function Questions({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="subheading">{title}</h3>
      <ol className="mt-3 list-decimal space-y-2.5 pl-5 marker:font-bold marker:text-pine">
        {items.map((q, i) => (
          <li key={`${i}-${q}`} className="pl-1">{q}</li>
        ))}
      </ol>
    </div>
  );
}

function CandidateDetail({ c, index, hasJob, aiPowered }: { c: RankedCandidate; index: number; hasJob: boolean; aiPowered: boolean }) {
  const noJob = "Add a job description to see this.";
  const name = candidateName(c.filename);
  const result = resultLabel(c.total, hasJob, c.contextFitPercent);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-mint px-5 py-6 md:px-8 md:py-7">
        <span aria-hidden="true" className={`hidden h-[60px] w-[60px] shrink-0 place-items-center rounded-full text-[21px] font-bold sm:grid ${AVATARS[index % AVATARS.length]}`}>
          {initials(name)}
        </span>
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="break-words text-[26px] font-bold leading-tight tracking-[-0.02em] text-pine md:text-[30px]">{name}</h2>
          <p className="break-all text-muted">{c.filename}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasJob && <span className="pill bg-white !px-4 !py-1.5 !text-base tabular-nums text-ok">{c.contextFitPercent}% job fit</span>}
          <span className={`pill !px-4 !py-1.5 !text-base tabular-nums ${TONE[result.tone]}`}>{result.label}, {c.total} of 30</span>
        </div>
      </div>

      <div className="space-y-9 px-5 py-6 md:px-8 md:py-8">
        <div className="grid gap-8 md:grid-cols-2">
          <section>
            <h3 className="subheading">On the resume</h3>
            <Items found items={c.matchedKeywords} empty={hasJob ? "No job requirements were found." : noJob} />
          </section>
          <section>
            <h3 className="subheading">Not on the resume</h3>
            <Items found={false} items={c.missingKeywords} empty={hasJob ? "None listed." : noJob} />
            {c.missingKeywords.length > 0 && <p className="mt-3 text-[15px] text-muted">The person may still have these. Ask.</p>}
          </section>
        </div>

        <section>
          <h3 className="subheading">Why this score</h3>
          <dl className="mt-3">
            {c.dimensions.map((d) => (
              <div key={d.dimension} className="grid gap-x-6 gap-y-3 border-t border-rule py-5 md:grid-cols-[170px_1fr]">
                <dt className="font-bold">
                  {d.dimension}
                  <span aria-hidden="true" className="mt-1.5 flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span key={n} className={`h-2 w-5 rounded-[3px] ${n <= d.score ? "bg-brand" : "bg-sand-dark"}`} />
                    ))}
                  </span>
                  <span className="mt-1 block text-[15px] font-normal tabular-nums text-muted">{d.score} of 5</span>
                </dt>
                <dd className="min-w-0 space-y-2 break-words pr-2">
                  {d.scoreReason && <p>{d.scoreReason}</p>}
                  {d.evidenceSnippet &&
                    (d.evidenceInResume ? (
                      <p className="leading-[1.7]">
                        <span className="sr-only">From the resume: </span>
                        <mark className="marked">{d.evidenceSnippet}</mark>
                      </p>
                    ) : (
                      <p className="text-muted">
                        <span className="font-semibold">{aiPowered ? "AI summary:" : "Not a direct quote:"}</span> {d.evidenceSnippet}
                      </p>
                    ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {c.risks.length > 0 && (
          <section>
            <h3 className="subheading">Check these</h3>
            <ul className="mt-3 space-y-4">
              {c.risks.map((r, i) => (
                <li key={`${i}-${r.riskType}`}>
                  <span className="mr-2 font-bold">{r.riskType}</span>
                  <span className={`pill ${TONE[RISK_TONE[r.level] ?? "warn"]}`}>{r.level} risk</span>
                  {r.bullets.map((b, j) => (
                    <p key={j} className="mt-1">{b}</p>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        )}

        {c.interviewKit.verifyQuestions.length + c.interviewKit.proofRequests.length > 0 && (
          <section className="space-y-7 rounded-xl bg-peach px-5 py-6 md:px-7">
            <Questions title="Ask in the interview" items={c.interviewKit.verifyQuestions} />
            <Questions title="Ask to see" items={c.interviewKit.proofRequests} />
          </section>
        )}
      </div>
    </>
  );
}

const fitColour = (percent: number) => (percent >= 60 ? "bg-brand" : percent >= 20 ? "bg-warn-bar" : "bg-coral");

/**
 * Wide screens show the list beside the chosen candidate. Phones open the details under the name,
 * which is why cards and details share one ordered column there.
 */
export function RankedList({ ranked, hasJob, aiPowered }: { ranked: RankedCandidate[]; hasJob: boolean; aiPowered: boolean }) {
  const [openId, setOpenId] = useState<string | null>(ranked[0]?.id ?? null);
  const openIndex = ranked.findIndex((c) => c.id === openId);
  const shownIndex = Math.max(openIndex, 0);
  const shown = ranked[shownIndex];
  if (!shown) return null;

  function choose(id: string, button: HTMLElement) {
    if (window.matchMedia("(min-width: 1024px)").matches) return setOpenId(id);
    setOpenId(id === openId ? null : id);
    // Closing the details above moves this card, so bring it back into view.
    requestAnimationFrame(() => button.scrollIntoView({ block: "nearest" }));
  }

  return (
    <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-6">
      <ol className="contents lg:block lg:space-y-2.5" aria-label="Candidates in ranked order">
        {ranked.map((c, i) => {
          const name = candidateName(c.filename);
          const open = c.id === openId;
          const percent = hasJob ? c.contextFitPercent : Math.round((c.total / 30) * 100);
          return (
            <li key={c.id} style={{ order: i * 2 }}>
              <button
                type="button"
                aria-expanded={open}
                aria-controls="candidate-detail"
                onClick={(e) => choose(c.id, e.currentTarget)}
                className={`grid w-full grid-cols-[18px_42px_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-2 bg-white p-4 text-left ${open ? "border-brand" : "border-transparent hover:border-rule"}`}
              >
                <span className="font-bold tabular-nums">{c.rank}</span>
                <span aria-hidden="true" className={`grid h-[42px] w-[42px] place-items-center rounded-full text-[15px] font-bold ${AVATARS[i % AVATARS.length]}`}>
                  {initials(name)}
                </span>
                <span className="min-w-0 leading-snug">
                  <span className="block break-words font-bold">{name}</span>
                  <span className="block break-words text-[15px] text-muted">Gap: {mainGap(c)}</span>
                  <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-sand-dark">
                    <span className={`block h-full rounded-full ${fitColour(percent)}`} style={{ width: `${percent}%` }} />
                  </span>
                </span>
                <span className="text-right leading-snug tabular-nums">
                  {hasJob && <span className="block text-xl font-bold">{c.contextFitPercent}%<span className="sr-only"> job fit</span></span>}
                  <span className={hasJob ? "text-[15px] text-muted" : "text-xl font-bold"}>{c.total}/30</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <article
        id="candidate-detail"
        style={{ order: shownIndex * 2 + 1 }}
        className={`overflow-hidden rounded-2xl bg-white ${openIndex === -1 ? "hidden lg:block" : ""}`}
      >
        <CandidateDetail c={shown} index={shownIndex} hasJob={hasJob} aiPowered={aiPowered} />
      </article>
    </div>
  );
}
