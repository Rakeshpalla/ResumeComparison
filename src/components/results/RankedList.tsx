"use client";

import { useState } from "react";
import type { RankedCandidate } from "./types";
import { GOOD_SCORE, JOB_POINTS, PARTIAL_SCORE, STATUS_LABEL, STRENGTH_POINTS, jobParts, missingMusts, requirementSummary, resultLabel, type RequirementResult, type RequirementStatus, type Tone } from "../../lib/overallScore";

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

const STATUS_TONE: Record<RequirementStatus, Tone> = { met: "ok", partly: "warn", missing: "bad" };

/** Resume text behind a result. Only real quotes are highlighted. */
function Evidence({ text, exact, aiPowered }: { text: string; exact?: boolean; aiPowered: boolean }) {
  if (!text) return null;
  return exact ? (
    <p className="leading-[1.7]">
      <span className="sr-only">From the resume: </span>
      <mark className="marked">{text}</mark>
    </p>
  ) : (
    <p className="text-muted">
      <span className="font-semibold">{aiPowered ? "AI summary:" : "Not a direct quote:"}</span> {text}
    </p>
  );
}

function Checklist({ items, aiPowered }: { items: RequirementResult[]; aiPowered: boolean }) {
  return (
    <ul className="mt-3">
      {items.map((r, i) => (
        <li key={`${i}-${r.text}`} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-t border-rule py-4">
          <div className="min-w-0 flex-1 basis-60 space-y-1 break-words">
            <p className="font-bold">
              {capitalise(r.text)}
              {!r.must && <span className="font-normal text-muted"> (nice to have)</span>}
            </p>
            <Evidence text={r.evidence} exact={r.evidenceInResume} aiPowered={aiPowered} />
            {r.note && <p className="text-[0.9375rem] text-muted">{r.note}</p>}
          </div>
          <span className={`pill ${TONE[STATUS_TONE[r.status]]}`}>{STATUS_LABEL[r.status]}</span>
        </li>
      ))}
    </ul>
  );
}

function CandidateDetail({ c, index, hasJob, aiPowered }: { c: RankedCandidate; index: number; hasJob: boolean; aiPowered: boolean }) {
  const noJob = "Add a job description to see this.";
  const name = candidateName(c.filename);
  const result = resultLabel(c);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-mint px-5 py-6 md:px-8 md:py-7">
        <span aria-hidden="true" className={`hidden h-[3.75rem] w-[3.75rem] shrink-0 place-items-center rounded-full text-[1.3125rem] font-bold sm:grid ${AVATARS[index % AVATARS.length]}`}>
          {initials(name)}
        </span>
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="break-words text-[1.625rem] font-bold leading-tight tracking-[-0.02em] text-pine md:text-[1.875rem]">{name}</h2>
          <p className="break-words text-muted">{c.filename}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`pill !px-4 !py-1.5 !text-base tabular-nums ${result.tone === "ok" ? "bg-white text-ok" : TONE[result.tone]}`}>
            {result.label}, {c.overall !== undefined ? `${c.overall} of 100` : `${c.total} of ${STRENGTH_POINTS}`}
          </span>
        </div>
      </div>

      <div className="space-y-9 px-5 py-6 md:px-8 md:py-8">
        {c.overall !== undefined && (
          <section>
            <h3 className="subheading">How the {c.overall} adds up</h3>
            <dl className="mt-3 tabular-nums">
              {[
                ...(c.requirements?.length ? jobParts(c.requirements) : [{ name: "Job requirements", points: c.jobPoints ?? 0, of: JOB_POINTS }]),
                { name: "Resume strength", points: c.total, of: STRENGTH_POINTS }
              ].map((row) => (
                <div key={row.name} className="flex justify-between gap-4 border-t border-rule py-3">
                  <dt>{row.name}</dt>
                  <dd className="font-bold">{row.points} of {row.of}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {c.requirements && c.requirements.length > 0 ? (
          <section>
            <h3 className="subheading">Job requirements</h3>
            <p className="mt-1 text-muted">{requirementSummary(c.requirements)}. Every candidate is checked against this same list.</p>
            <Checklist items={c.requirements} aiPowered={aiPowered} />
            {c.missingKeywords.length > 0 && <p className="border-t border-rule pt-4 text-[0.9375rem] text-muted">The person may still have what wasn&apos;t found. Ask.</p>}
          </section>
        ) : (
        <div className="grid gap-8 md:grid-cols-2">
          <section>
            <h3 className="subheading">On the resume</h3>
            <Items found items={c.matchedKeywords} empty={hasJob ? "No job requirements were found." : noJob} />
          </section>
          <section>
            <h3 className="subheading">Not on the resume</h3>
            <Items found={false} items={c.missingKeywords} empty={hasJob ? "None listed." : noJob} />
            {c.missingKeywords.length > 0 && <p className="mt-3 text-[0.9375rem] text-muted">The person may still have these. Ask.</p>}
          </section>
        </div>
        )}

        <section>
          <h3 className="subheading">Resume strength</h3>
          <dl className="mt-3">
            {c.dimensions.map((d) => (
              <div key={d.dimension} className="grid gap-x-6 gap-y-3 border-t border-rule py-5 md:grid-cols-[10.625rem_1fr]">
                <dt className="font-bold">
                  {d.dimension}
                  <span aria-hidden="true" className="mt-1.5 flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span key={n} className={`h-2 w-5 rounded-[3px] ${n <= d.score ? "bg-brand" : "bg-sand-dark"}`} />
                    ))}
                  </span>
                  <span className="mt-1 block text-[0.9375rem] font-normal tabular-nums text-muted">{d.score} of 5</span>
                </dt>
                <dd className="min-w-0 space-y-2 break-words pr-2">
                  {d.scoreReason && <p>{d.scoreReason}</p>}
                  <Evidence text={d.evidenceSnippet} exact={d.evidenceInResume} aiPowered={aiPowered} />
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

const scoreColour = (percent: number) => (percent >= GOOD_SCORE ? "bg-brand" : percent >= PARTIAL_SCORE ? "bg-warn-bar" : "bg-coral");

const PAGE = 25;
type Group = { label: string; tone: string; has: (c: RankedCandidate) => boolean };
const JOB_GROUPS: Group[] = [
  { label: `${GOOD_SCORE} or more`, tone: "bg-ok-soft text-ok", has: (c) => (c.overall ?? 0) >= GOOD_SCORE },
  { label: `${PARTIAL_SCORE} to ${GOOD_SCORE - 1}`, tone: "bg-warn-soft text-warn", has: (c) => (c.overall ?? 0) >= PARTIAL_SCORE && (c.overall ?? 0) < GOOD_SCORE },
  { label: `Under ${PARTIAL_SCORE}`, tone: "bg-bad-soft text-bad", has: (c) => (c.overall ?? 0) < PARTIAL_SCORE }
];
const SCORE_GROUPS: Group[] = [
  { label: "23 or more", tone: "bg-ok-soft text-ok", has: (c) => c.total >= 23 },
  { label: "18 to 22", tone: "bg-warn-soft text-warn", has: (c) => c.total >= 18 && c.total < 23 },
  { label: "Under 18", tone: "bg-bad-soft text-bad", has: (c) => c.total < 18 }
];

/** Scores before the last change to the job or checklist, by candidate. */
export type Before = Map<string, number>;

function missingLine(c: RankedCandidate): string | null {
  const missing = missingMusts(c.requirements);
  if (missing.length === 0) return null;
  return missing.length === 1 ? `Must-have not found: ${missing[0]}` : `${missing.length} must-haves not found`;
}

/** Search and filters for a long list, above the ranking itself. */
export function RankedList({ ranked, hasJob, aiPowered, before }: { ranked: RankedCandidate[]; hasJob: boolean; aiPowered: boolean; before?: Before }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<number | null>(null);
  const groups = hasJob ? JOB_GROUPS : SCORE_GROUPS;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = ranked.filter((c) => {
    if (group !== null && !groups[group].has(c)) return false;
    const text = [candidateName(c.filename), c.filename, ...c.matchedKeywords, ...(c.requirements ?? []).map((q) => q.evidence)].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  if (ranked.length <= 10) return <Ranking ranked={ranked} hasJob={hasJob} aiPowered={aiPowered} before={before} />;

  const chip = "min-h-[2.75rem] rounded-full border-2 px-4 font-bold tabular-nums";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="search"
          aria-label="Search by name or skill"
          placeholder="Search by name or skill"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="input !w-full !py-2.5 sm:!w-[18.125rem]"
        />
        <div role="group" aria-label="Filter by score" className="flex flex-wrap gap-2.5">
          <button type="button" aria-pressed={group === null} onClick={() => setGroup(null)} className={`${chip} bg-white text-pine ${group === null ? "border-brand" : "border-transparent hover:border-rule"}`}>
            All {ranked.length}
          </button>
          {groups.map((g, i) => (
            <button key={g.label} type="button" aria-pressed={group === i} onClick={() => setGroup(group === i ? null : i)} className={`${chip} ${g.tone} ${group === i ? "border-current" : "border-transparent hover:border-rule"}`}>
              {g.label}: {ranked.filter(g.has).length}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="mb-4 mt-3 text-muted">
        {matches.length === ranked.length ? `${ranked.length} candidates, best first` : `${matches.length} of ${ranked.length} candidates shown`}
      </p>
      {matches.length > 0 ? (
        // A new search or filter starts again from the top of the list.
        <Ranking key={`${group}-${query}`} ranked={matches} hasJob={hasJob} aiPowered={aiPowered} before={before} />
      ) : (
        <p className="rounded-2xl bg-white px-5 py-6">
          Nobody matches that.{" "}
          <button type="button" className="link" onClick={() => { setQuery(""); setGroup(null); }}>
            Show everyone
          </button>
        </p>
      )}
    </div>
  );
}

/**
 * Wide screens show the list beside the chosen candidate. Phones open the details under the name,
 * which is why cards and details share one ordered column there.
 */
function Ranking({ ranked, hasJob, aiPowered, before }: { ranked: RankedCandidate[]; hasJob: boolean; aiPowered: boolean; before?: Before }) {
  const [limit, setLimit] = useState(PAGE);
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
    <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[25rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      <ol className="contents lg:block lg:space-y-2.5" aria-label="Candidates in ranked order">
        {ranked.slice(0, limit).map((c, i) => {
          const name = candidateName(c.filename);
          const open = c.id === openId;
          const old = before?.get(c.id);
          const percent = c.overall ?? Math.round((c.total / STRENGTH_POINTS) * 100);
          return (
            <li key={c.id} style={{ order: i * 2 }}>
              <button
                type="button"
                aria-expanded={open}
                aria-controls="candidate-detail"
                onClick={(e) => choose(c.id, e.currentTarget)}
                className={`grid w-full grid-cols-[minmax(1.125rem,auto)_2.625rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-2 bg-white p-4 text-left max-[359px]:grid-cols-[minmax(1.125rem,auto)_minmax(0,1fr)_auto] ${open ? "border-brand" : "border-transparent hover:border-rule"}`}
              >
                <span className="font-bold tabular-nums">{c.rank}</span>
                <span aria-hidden="true" className={`grid h-[2.625rem] w-[2.625rem] place-items-center rounded-full text-[0.9375rem] max-[359px]:hidden font-bold ${AVATARS[(c.rank - 1) % AVATARS.length]}`}>
                  {initials(name)}
                </span>
                <span className="min-w-0 leading-snug">
                  <span className="block break-words font-bold">{name}</span>
                  <span className="block break-words text-[0.9375rem] text-muted">{c.requirements?.length ? requirementSummary(c.requirements) : `Gap: ${mainGap(c)}`}</span>
                  {missingLine(c) && <span className="block break-words text-[0.9375rem] font-semibold text-bad">{missingLine(c)}</span>}
                  <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-sand-dark">
                    <span className={`block h-full rounded-full ${scoreColour(percent)}`} style={{ width: `${percent}%` }} />
                  </span>
                </span>
                <span className="text-right leading-snug tabular-nums">
                  <span className="text-xl font-bold">{c.overall ?? c.total}</span>
                  <span className="text-[0.9375rem] text-muted">/{c.overall !== undefined ? 100 : STRENGTH_POINTS}</span>
                  {old !== undefined && c.overall !== undefined && old !== c.overall && <span className="block text-[0.9375rem] text-muted">was {old}</span>}
                </span>
              </button>
            </li>
          );
        })}
        {ranked.length > limit && (
          <li style={{ order: limit * 2 }}>
            <button type="button" className="btn-quiet w-full" onClick={() => setLimit((n) => n + PAGE)}>
              Show {Math.min(PAGE, ranked.length - limit)} more
            </button>
          </li>
        )}
      </ol>
      {/* On wide screens the details stay in view while the list scrolls. */}
      <article
        key={shown.id}
        id="candidate-detail"
        tabIndex={-1}
        style={{ order: shownIndex * 2 + 1 }}
        className={`overflow-hidden rounded-2xl bg-white lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto ${openIndex === -1 ? "hidden lg:block" : ""}`}
      >
        <CandidateDetail c={shown} index={shown.rank - 1} hasJob={hasJob} aiPowered={aiPowered} />
      </article>
    </div>
  );
}
