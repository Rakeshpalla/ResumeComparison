"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ContactEmail } from "../../../../components/ContactEmail";
import { trackComparison } from "../../../../lib/analytics-events";
import { Progress } from "../../../../components/results/Progress";
import { candidateName, RankedList } from "../../../../components/results/RankedList";
import type { ComparisonResponse, FileProblem, RankResponse } from "../../../../components/results/types";

const signInPage = () => (process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload");

function firstLine(text: string) {
  const line = text.trim().split("\n")[0].trim();
  return line.length > 90 ? `${line.slice(0, 90).trimEnd()}…` : line;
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
  const [attempt, setAttempt] = useState(0);
  // null until the saved job description has been looked up, so the first ranking already uses it.
  const [job, setJob] = useState<string | null>(null);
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
    if (!tracked.current) {
      tracked.current = true;
      trackComparison(sessionId, count ?? 0, job.length > 0);
    }
    const controller = new AbortController();
    setRank(null);
    setRankFailed(false);
    (async () => {
      try {
        const response = await fetch(`/api/sessions/${sessionId}/rank?lens=hiring`, {
          cache: "no-store",
          signal: controller.signal,
          ...(job
            ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contextText: job }) }
            : {})
        });
        if (response.status === 401) {
          window.location.href = signInPage();
          return;
        }
        if (!response.ok) throw new Error();
        setRank((await response.json()) as RankResponse);
      } catch {
        if (!controller.signal.aborted) setRankFailed(true);
      }
    })();
    return () => controller.abort();
  }, [sessionId, ready, count, job, attempt]);

  function applyJob(next: string) {
    const text = next.trim();
    try {
      if (text) window.localStorage.setItem(`jdText:${sessionId}`, text);
      else window.localStorage.removeItem(`jdText:${sessionId}`);
    } catch {
      // Storage can be blocked; the ranking still uses the new text.
    }
    setDraft(text);
    setEditingJob(false);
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
  if (!rank) return <Progress stage="scoring" count={count} />;

  const problems: FileProblem[] = [
    ...uploadFailures,
    ...(data.failedDocuments ?? []),
    ...(rank.unscoredDocuments ?? []).map((d) => ({
      filename: d.filename,
      reason: "The AI could not score this resume. Reload the page to try again."
    }))
  ];

  return (
    <div>
      <h1 className="title break-words">
        {rank.recommendation.strength !== "none" && rank.ranked[0]
          ? `Start with ${candidateName(rank.ranked[0].filename)}`
          : "No strong match in this batch"}
      </h1>
      <p className="mt-2 max-w-[75ch] break-words text-[19px] leading-normal">
        {rank.ranked.length} resumes ranked
        {job ? (
          <>
            {" "}for <strong className="font-bold">{firstLine(job)}</strong>
          </>
        ) : (
          " on general quality, because there is no job description"
        )}
        . {rank.aiPowered ? "AI scores can be wrong. " : "These scores can be wrong. "}
        <strong className="font-bold">You make the final decision.</strong>
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="btn-quiet" aria-expanded={editingJob} onClick={() => setEditingJob((v) => !v)}>
          {job ? "Edit job description" : "Add a job description"}
        </button>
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

      {rank.recommendation.strength === "none" && (
        <p className="mt-6 max-w-[760px] rounded-xl bg-bad-soft px-5 py-4">
          <strong className="text-bad">{rank.recommendation.headline}.</strong> {rank.recommendation.subtext}
        </p>
      )}

      {rank.scoringNotice && (
        <p role="status" className="mt-6 max-w-[760px] rounded-xl bg-warn-soft px-5 py-4">
          <strong className="text-warn">Simpler scoring used.</strong> {rank.scoringNotice}
        </p>
      )}

      {problems.length > 0 && (
        <div role="alert" className="mt-6 max-w-[760px] rounded-xl bg-warn-soft px-5 py-4">
          <p className="font-bold text-warn">
            {problems.length === 1 ? "1 file is not included in these results" : `${problems.length} files are not included in these results`}
          </p>
          <ul className="mt-1 space-y-1">
            {problems.map((f, i) => (
              <li key={`${f.filename}-${i}`} className="break-words">
                <span className="font-semibold">{f.filename}</span>: {f.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8">
        <RankedList ranked={rank.ranked} hasJob={rank.contextUsed} aiPowered={rank.aiPowered} />
      </div>

      <details className="mt-8 rounded-2xl bg-white px-5 py-4 md:px-7">
        <summary className="cursor-pointer font-bold text-pine">How the ranking works</summary>
        <div className="mt-3 max-w-[75ch] space-y-3">
          <p>
            Each resume gets up to 5 points for six things: role fit, scope and seniority, evidence and metrics, ownership
            and leadership, clarity and structure, and risk signals. A higher risk score means fewer concerns.
          </p>
          <p>
            Resumes are ordered by job fit when there is a job description, then by total score, clarity and risk. If AI
            scoring is unavailable, we use keyword scoring. Close results are then separated by must-have skills,
            experience, measurable achievements, education and career progression.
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
