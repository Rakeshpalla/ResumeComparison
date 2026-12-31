"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ContactEmail } from "../../../../components/ContactEmail";
import { trackComparison } from "../../../../lib/analytics-events";
import { scoreInGroups } from "../../../../lib/scoreInGroups";
import { SCORE_RULE, mustsNobodyShows, type JobRequirement } from "../../../../lib/overallScore";
import { ChecklistEditor } from "../../../../components/results/ChecklistEditor";
import { ExportMenu } from "../../../../components/results/ExportMenu";
import { Progress, type Scored } from "../../../../components/results/Progress";
import { candidateName, RankedList, type Before } from "../../../../components/results/RankedList";
import type { ComparisonResponse, FileProblem, RankResponse } from "../../../../components/results/types";

const signInPage = () => (process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload");

function firstLine(text: string) {
  const line = text.trim().split("\n")[0].trim();
  return line.length > 90 ? `${line.slice(0, 90).trimEnd()}…` : line;
}

async function postChecklist(sessionId: string, body: object, signal?: AbortSignal) {
  const response = await fetch(`/api/sessions/${sessionId}/checklist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal
  });
  if (response.status === 401) window.location.href = signInPage();
  if (!response.ok) throw new Error();
  return (await response.json()) as { requirements: JobRequirement[] | null; confirmed: boolean };
}

function Problem({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <section role="alert" className="max-w-[640px]">
      <h1 className="title">{title}</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-ink">{message}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {onRetry && (
          <button type="button" className="btn" onClick={onRetry}>
            Try again
          </button>
        )}
        <Link href="/upload" className={onRetry ? "btn-quiet" : "btn"}>
          Back to upload
        </Link>
      </div>
      <p className="mt-6 text-muted">
        Still stuck? Email <ContactEmail />
      </p>
    </section>
  );
}

export default function ComparePage() {
  const params = useParams();
  const sessionId = (params?.sessionId as string) ?? "";
  const [data, setData] = useState<ComparisonResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rank, setRank] = useState<RankResponse | null>(null);
  const [rankFailed, setRankFailed] = useState(false);
  const [scored, setScored] = useState<Scored | null>(null);
  const [attempt, setAttempt] = useState(0);
  // null until the saved job description has been looked up, so the first ranking already uses it.
  const [job, setJob] = useState<string | null>(null);
  // The checklist for `job`. Scoring waits until the recruiter has approved it. Without a job
  // description, or when the AI couldn't make a list, `items` is null and scoring goes straight ahead.
  const [list, setList] = useState<{ job: string; items: JobRequirement[] | null; approved: boolean; version: number } | null>(null);
  // What the scores were before the last edit, so the page can show what changed.
  const [before, setBefore] = useState<Before | undefined>();
  const [editingList, setEditingList] = useState(false);
  const [draft, setDraft] = useState("");
  const [editingJob, setEditingJob] = useState(false);
  const [uploadFailures, setUploadFailures] = useState<FileProblem[]>([]);
  const processStarted = useRef(false);
  const tracked = useRef(false);

  useEffect(() => {
    let saved = "";
    try {
      saved = window.localStorage.getItem(`jdText:${sessionId}`)?.trim() ?? "";
      const failures = window.sessionStorage.getItem(`uploadFailures:${sessionId}`);
      if (failures) setUploadFailures(JSON.parse(failures) as FileProblem[]);
    } catch {
      // Storage can be blocked; carry on without the saved values.
    }
    setJob(saved);
    setDraft(saved);
  }, [sessionId]);

  // Read the resumes, checking again until the server has finished with them.
  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const response = await fetch(`/api/sessions/${sessionId}/compare?ai=0`, { cache: "no-store" });
        if (response.status === 401) {
          window.location.href = signInPage();
          return;
        }
        const payload = (await response.json().catch(() => ({}))) as ComparisonResponse;
        if (!active) return;
        if (!response.ok) throw new Error(payload.error || "We couldn't load these results.");
        setData((prev) =>
          prev?.status === payload.status && prev.documents.length === payload.documents.length ? prev : payload
        );
        setError(payload.status === "FAILED" ? payload.error || "The resumes could not be read." : null);
        // Opened before the resumes were read (for example from a saved link): start reading them once.
        if (payload.status === "PENDING" && payload.documents.length >= 2 && !processStarted.current) {
          processStarted.current = true;
          fetch(`/api/sessions/${sessionId}/process`, { method: "POST" }).catch(() => {});
        }
        if (payload.status === "PENDING" || payload.status === "PROCESSING") timer = setTimeout(poll, 3000);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "We couldn't load these results.");
      }
    }
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sessionId, attempt]);

  const ready = data?.status === "COMPLETED" && data.documents.length >= 2;
  const count = data?.documents.length;

  useEffect(() => {
    if (!ready || job === null) return;
    if (!job) {
      setList({ job, items: null, approved: true, version: 0 });
      return;
    }
    const controller = new AbortController();
    setRankFailed(false);
    (async () => {
      try {
        const { requirements, confirmed } = await postChecklist(sessionId, { contextText: job }, controller.signal);
        setList((prev) => {
          const same = prev?.job === job && prev.approved && confirmed;
          return same ? prev : { job, items: requirements, approved: confirmed || requirements === null, version: 0 };
        });
      } catch {
        if (!controller.signal.aborted) setRankFailed(true);
      }
    })();
    return () => controller.abort();
  }, [sessionId, ready, job, attempt]);

  const cleared = list !== null && list.job === job && list.approved;
  const version = list?.version;

  useEffect(() => {
    if (!ready || job === null || !cleared) return;
    if (!tracked.current) {
      tracked.current = true;
      trackComparison(count ?? 0, job.length > 0);
    }
    const controller = new AbortController();
    setRank(null);
    setRankFailed(false);
    setScored(null);
    const post = async (path: string, body: object) => {
      const response = await fetch(`/api/sessions/${sessionId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contextText: job, ...body }),
        cache: "no-store",
        signal: controller.signal
      });
      if (response.status === 401) window.location.href = signInPage();
      return response;
    };
    (async () => {
      try {
        // Ask which resumes still need a score, score those in small groups, then rank everyone together.
        const check = await post("score", {});
        if (!check.ok) throw new Error();
        const { pending } = (await check.json()) as { pending: string[] };
        if (pending.length > 0) {
          const total = count ?? pending.length;
          const before = Math.max(total - pending.length, 0);
          const started = Date.now();
          setScored({ done: before, total, minutesLeft: null });
          await scoreInGroups(
            pending,
            async (documentIds) => {
              if (controller.signal.aborted) return "stop";
              try {
                const response = await post("score", { documentIds });
                if (response.status === 429 || response.status === 401) return "stop";
                return response.ok ? ((await response.json()) as { pending: string[] }).pending : documentIds;
              } catch {
                return documentIds;
              }
            },
            (done) => {
              if (controller.signal.aborted) return;
              const msLeft = ((Date.now() - started) / done) * (pending.length - done);
              setScored({ done: before + done, total, minutesLeft: pending.length > 30 ? Math.ceil(msLeft / 60_000) : null });
            }
          );
          if (controller.signal.aborted) return;
        }
        const response = await post("rank", {});
        if (!response.ok) throw new Error();
        setRank((await response.json()) as RankResponse);
      } catch {
        if (!controller.signal.aborted) setRankFailed(true);
      }
    })();
    return () => controller.abort();
  }, [sessionId, ready, count, job, attempt, cleared, version]);

  /** Take the old results off the page while the new ones are worked out, but keep their scores to compare. */
  function startAgain() {
    if (rank) setBefore(new Map(rank.ranked.flatMap((c) => (c.overall === undefined ? [] : [[c.id, c.overall] as const]))));
    setRank(null);
  }

  async function saveList(items: JobRequirement[]) {
    if (job === null) return;
    const saved = await postChecklist(sessionId, { contextText: job, requirements: items });
    startAgain();
    setEditingList(false);
    setList((prev) => ({ job, items: saved.requirements, approved: true, version: (prev?.version ?? 0) + 1 }));
  }

  function applyJob(next: string) {
    const text = next.trim();
    try {
      if (text) window.localStorage.setItem(`jdText:${sessionId}`, text);
      else window.localStorage.removeItem(`jdText:${sessionId}`);
    } catch {
      // Storage can be blocked; the ranking still uses the new text.
    }
    startAgain();
    setDraft(text);
    setEditingJob(false);
    setEditingList(false);
    setJob(text);
  }

  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };

  if (!sessionId) return <Problem title="These results don't exist" message="The link is incomplete. Upload the resumes again to get a new ranking." />;
  if (error) {
    return data?.status === "FAILED" ? (
      <Problem title="We couldn't rank these resumes" message={error} />
    ) : (
      <Problem title="We couldn't load these results" message={error} onRetry={retry} />
    );
  }
  if (rankFailed) {
    return <Problem title="Scoring didn't finish" message="Your resumes were read, but we couldn't score them. No scores were made up. Please try again." onRetry={retry} />;
  }
  if (!data) return <Progress stage="loading" />;
  if (data.status !== "COMPLETED") return <Progress stage="reading" count={count} />;
  if (!ready) return <Problem title="There's nothing to rank" message="This batch has fewer than two readable resumes. Upload at least two." />;
  const problems: FileProblem[] = [...uploadFailures, ...(data.failedDocuments ?? [])];
  const notIncluded = problems.length > 0 && (
        <div role="alert" className="mt-6 max-w-[760px] rounded-xl bg-warn-soft px-5 py-4">
          <p className="font-bold text-warn">
            {problems.length === 1 ? "1 file is not included in these results" : `${problems.length} files are not included in these results`}
          </p>
          <ul className="mt-1 max-h-[260px] space-y-1 overflow-y-auto" tabIndex={problems.length > 8 ? 0 : undefined}>
            {problems.map((f, i) => (
              <li key={`${f.filename}-${i}`} className="break-words">
                <span className="font-semibold">{f.filename}</span>: {f.reason}
              </li>
            ))}
          </ul>
        </div>
      );

  if (!list || list.job !== job) return <Progress stage="checklist" count={count} />;
  if (!list.approved) {
    return (
      <section className="max-w-[860px]">
        <h1 className="title">Check the list before we score</h1>
        <p className="mb-6 mt-2 max-w-[65ch] text-[19px] leading-normal">
          {list.items?.length
            ? "We made this from your job description. Every resume is checked against it. Missing a must-have costs the most points."
            : "We couldn't find any requirements in your job description. Add what matters, and every resume is checked against it."}
        </p>
        {notIncluded && <div className="mb-6">{notIncluded}</div>}
        <ChecklistEditor items={list.items ?? []} count={count ?? 0} onSave={saveList} />
      </section>
    );
  }
  if (!rank) return <Progress stage="scoring" count={count} scored={scored} />;

  const unscored = rank.unscoredDocuments ?? [];
  const compared = rank.ranked.filter((c) => c.overall !== undefined && before?.has(c.id));
  const changed = compared.filter((c) => before?.get(c.id) !== c.overall).length;
  const nobodyShows = mustsNobodyShows(rank.ranked);
  const tied = rank.ranked.filter((c) => c.rank === 1).length;

  return (
    <div>
      <h1 className="title break-words">
        {rank.recommendation.strength !== "none" && rank.ranked[0]
          ? tied > 1
            ? `${tied} candidates are tied for first`
            : `Start with ${candidateName(rank.ranked[0].filename)}`
          : "No strong match in this batch"}
      </h1>
      <p className="mt-2 max-w-[75ch] break-words text-[19px] leading-normal">
        {rank.ranked.length} resumes ranked
        {job && rank.contextUsed ? (
          <>
            {" "}for <strong className="font-bold">{firstLine(job)}</strong>
          </>
        ) : (
          ` on general quality, because ${job ? "the checklist is empty" : "there is no job description"}`
        )}
        . {rank.aiPowered ? "AI scores can be wrong. " : "These scores can be wrong. "}
        <strong className="font-bold">You make the final decision.</strong>
      </p>

      <div className="relative mt-5 flex flex-wrap items-start gap-3">
        <button type="button" className="btn-quiet" aria-expanded={editingJob} onClick={() => { setEditingJob((v) => !v); setEditingList(false); }}>
          {job ? "Edit job description" : "Add a job description"}
        </button>
        {list.items && rank.aiPowered && (
          <button type="button" className="btn-quiet" aria-expanded={editingList} onClick={() => { setEditingList((v) => !v); setEditingJob(false); }}>
            Edit checklist
          </button>
        )}
        <ExportMenu
          data={{
            job: (rank.contextUsed && job) || "",
            date: new Date().toLocaleDateString("en-CA"),
            ranked: rank.ranked,
            aiPowered: rank.aiPowered,
            unscored: unscored.map((d) => d.filename),
            nameOf: candidateName
          }}
        />
        <Link href="/upload" className="btn">
          Rank another batch
        </Link>
      </div>

      {editingJob && (
        <form
          className="mt-5 max-w-[760px] rounded-2xl bg-white p-5 md:p-7"
          onSubmit={(e) => {
            e.preventDefault();
            applyJob(draft);
          }}
        >
          <label htmlFor="job" className="font-semibold">
            Job description
          </label>
          <textarea
            id="job"
            rows={8}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="input mt-2"
          />
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="submit" className="btn" disabled={draft.trim() === job}>
              Rank again with this job
            </button>
            {job && (
              <button type="button" className="btn-quiet" onClick={() => applyJob("")}>
                Rank without a job description
              </button>
            )}
          </div>
        </form>
      )}

      {editingList && list.items && (
        <section aria-label="Edit checklist" className="mt-5 max-w-[860px]">
          <ChecklistEditor items={list.items} count={count ?? 0} onSave={saveList} onCancel={() => setEditingList(false)} />
        </section>
      )}

      {compared.length > 0 && (
        <p role="status" className="mt-6 max-w-[760px] rounded-xl bg-mint px-5 py-4">
          <strong className="text-ok">Ranked again with your changes.</strong>{" "}
          {changed === 0 ? "No scores changed." : `${changed} of ${compared.length} scores changed. The old score is shown under the new one.`}
        </p>
      )}

      {nobodyShows.length > 0 && (
        <p className="mt-6 max-w-[760px] break-words rounded-xl bg-bad-soft px-5 py-4">
          <strong className="text-bad">{nobodyShows.length === 1 ? "No resume shows this must-have:" : "No resume shows these must-haves:"}</strong>{" "}
          {nobodyShows.join("; ")}. Candidates are still ranked on everything else.
        </p>
      )}

      {rank.recommendation.strength === "none" && nobodyShows.length === 0 && (
        <p className="mt-6 max-w-[760px] rounded-xl bg-bad-soft px-5 py-4">
          <strong className="text-bad">{rank.recommendation.headline}.</strong> {rank.recommendation.subtext}
        </p>
      )}

      {rank.scoringNotice && (
        <p role="status" className="mt-6 max-w-[760px] rounded-xl bg-warn-soft px-5 py-4">
          <strong className="text-warn">Simpler scoring used.</strong> {rank.scoringNotice}
        </p>
      )}

      {unscored.length > 0 && (
        <div role="alert" className="mt-6 max-w-[760px] rounded-xl bg-warn-soft px-5 py-4">
          <p className="font-bold text-warn">
            {unscored.length === 1 ? "1 resume has no score yet" : `${unscored.length} resumes have no score yet`}
          </p>
          <p className="mt-1">
            The AI didn&apos;t score {unscored.length === 1 ? "it" : "them"}, so {unscored.length === 1 ? "it is" : "they are"} not in
            this ranking. The scores already made are saved.
          </p>
          <details className="mt-1">
            <summary className="cursor-pointer font-semibold">Show {unscored.length === 1 ? "the file name" : "file names"}</summary>
            <ul className="mt-1 max-h-[260px] overflow-y-auto" tabIndex={0}>
              {unscored.map((d) => (
                <li key={d.id} className="break-words">{d.filename}</li>
              ))}
            </ul>
          </details>
          <button type="button" className="btn-quiet mt-3" onClick={retry}>
            Score the rest
          </button>
        </div>
      )}

      {notIncluded}

      <div className="mt-8">
        <RankedList ranked={rank.ranked} hasJob={rank.contextUsed} aiPowered={rank.aiPowered} before={before} />
      </div>

      <details className="mt-8 rounded-2xl bg-white px-5 py-4 md:px-7">
        <summary className="cursor-pointer font-bold text-pine">How the ranking works</summary>
        <div className="mt-3 max-w-[75ch] space-y-3">
          <p>
            With a job description, each score is out of 100. Up to 70 points come from the job requirements: the AI
            suggests a checklist from your job description, you approve or change it, and every resume is checked against that
            same list. {SCORE_RULE}
          </p>
          <p>
            The other 30 points are for resume strength. Each resume gets up to 5 for six things: role fit, scope and
            seniority, evidence and metrics, ownership and leadership, clarity and structure, and risk signals. A higher risk
            score means fewer concerns. Without a job description, only these 30 points are used.
          </p>
          <p>
            The highest score comes first, and equal scores share a rank. If AI scoring is unavailable, we use fixed rules
            instead. They look for each job requirement in the work history, count skills that are only listed for less, and
            take relevant years into account.
          </p>
          <p>
            <mark className="marked">Highlighted text</mark> is in the resume word for word. Text marked &ldquo;AI summary&rdquo; is
            the AI&apos;s own wording, so check it against the resume.
          </p>
        </div>
      </details>

      {data.documents.length === 2 && data.rows.length > 0 && (
        <details className="mt-2.5 rounded-2xl bg-white px-5 py-4 md:px-7">
          <summary className="cursor-pointer font-bold text-pine">Details found in both resumes</summary>
          <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Details found in both resumes">
            <table className="w-full min-w-[560px] text-left text-[15px]">
              <thead>
                <tr className="border-b border-rule">
                  <th scope="col" className="py-2 pr-4 font-medium text-muted">Detail</th>
                  {data.documents.map((d) => (
                    <th key={d.id} scope="col" className="break-all py-2 pr-4 font-semibold">{d.filename}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.key} className="border-b border-rule align-top">
                    <th scope="row" className="py-2 pr-4 font-semibold">{row.displayName}</th>
                    {data.documents.map((d) => (
                      <td key={d.id} className="break-words py-2 pr-4">{row.values[d.id] || "Not found"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
