"use client";

import { useState } from "react";
import { RETENTION_DAYS } from "../../lib/limits";

/** Lets the recruiter delete a batch now instead of waiting for it to expire. */
export function DeleteBatch({ sessionId }: { sessionId: string }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
      // 404 means it is already gone, for example deleted in another tab.
      if (!response.ok && response.status !== 404) throw new Error();
      try {
        window.localStorage.removeItem(`jdText:${sessionId}`);
        window.sessionStorage.removeItem(`uploadFailures:${sessionId}`);
      } catch {
        // Storage can be blocked; the saved batch is deleted either way.
      }
      window.location.replace("/upload");
    } catch {
      setError("We couldn't delete this batch. Please try again.");
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="delete-batch" className="mt-10 max-w-[47.5rem] rounded-2xl bg-mint px-5 py-5 md:px-7">
      <h2 id="delete-batch" className="subheading">Finished with these resumes?</h2>
      <p className="mt-1">
        {asking
          ? "This deletes the resume text, checklist and scores. You can't undo it, so export the results first if you need them."
          : `We delete them automatically after ${RETENTION_DAYS} days, or you can delete them now.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {asking ? (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => void remove()}>
              {busy ? "Deleting" : "Yes, delete them"}
            </button>
            <button type="button" className="btn-quiet" disabled={busy} onClick={() => setAsking(false)}>
              Keep them
            </button>
          </>
        ) : (
          <button type="button" className="btn-quiet" onClick={() => setAsking(true)}>
            Delete this batch
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-3 font-semibold text-bad">{error}</p>}
    </section>
  );
}
