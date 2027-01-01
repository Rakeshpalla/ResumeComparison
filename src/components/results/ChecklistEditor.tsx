"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_REQUIREMENTS, MAX_REQUIREMENT_CHARS } from "../../lib/limits";
import { tidyChecklist, type JobRequirement } from "../../lib/overallScore";

type Row = JobRequirement & { id: number };

export function ChecklistEditor({
  items,
  count,
  onSave,
  onCancel
}: {
  items: JobRequirement[];
  count: number;
  /** Throws when the list could not be saved. */
  onSave: (list: JobRequirement[]) => Promise<void>;
  /** Given when editing from finished results, where there is something to go back to. */
  onCancel?: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => items.map((r, id) => ({ ...r, id })));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const nextId = useRef(items.length);
  const focusId = useRef<number | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focusId.current === null) return;
    document.getElementById(`requirement-${focusId.current}`)?.focus();
    focusId.current = null;
  }, [rows]);

  const change = (id: number, patch: Partial<JobRequirement>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const list = tidyChecklist(rows);
  // Wording, additions and removals need new AI scores. Must-have or nice-to-have only changes the sums.
  const rescoring = JSON.stringify(list.map((r) => r.text)) !== JSON.stringify(items.map((r) => r.text));

  const changed = rescoring || JSON.stringify(list.map((r) => r.must)) !== JSON.stringify(items.map((r) => r.must));

  async function save() {
    setBusy(true);
    setFailed(false);
    try {
      await onSave(list);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy}>
        <legend className="sr-only">Job requirements</legend>
        <ul className="rounded-2xl bg-white px-4 md:px-7">
          {rows.length === 0 && <li className="border-b border-rule py-5">No requirements on the list. Add some, or resumes are ranked on general quality only.</li>}
          {rows.map((r, i) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 border-b border-rule py-4">
              <textarea
                id={`requirement-${r.id}`}
                aria-label={`Requirement ${i + 1}`}
                rows={Math.max(1, Math.ceil(r.text.length / 48))}
                maxLength={MAX_REQUIREMENT_CHARS}
                value={r.text}
                placeholder="For example: 3+ years in procurement"
                onChange={(e) => change(r.id, { text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                className="input min-w-0 flex-1 basis-[16.25rem] resize-none !px-3 !py-2.5 [field-sizing:content]"
              />
              <div role="group" aria-label={`Importance of requirement ${i + 1}`} className="flex overflow-hidden rounded-[10px] border border-field">
                {[true, false].map((must) => (
                  <button
                    key={String(must)}
                    type="button"
                    aria-pressed={r.must === must}
                    onClick={() => change(r.id, { must })}
                    className={`min-h-[2.75rem] px-3 text-[0.9375rem] font-bold ${r.must === must ? "bg-pine text-white" : "bg-white text-pine hover:bg-mint-light"}`}
                  >
                    {must ? "Must have" : "Nice to have"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label={`Remove requirement ${i + 1}`}
                onClick={() => {
                  setRows((prev) => prev.filter((x) => x.id !== r.id));
                  addButton.current?.focus();
                }}
                className="min-h-[2.75rem] px-2 font-semibold text-bad underline underline-offset-4"
              >
                Remove
              </button>
            </li>
          ))}
          <li className="py-4">
            <button
              ref={addButton}
              type="button"
              className="link min-h-[2.75rem]"
              onClick={() => {
                if (rows.length >= MAX_REQUIREMENTS) return;
                focusId.current = nextId.current++;
                setRows((prev) => [...prev, { id: focusId.current!, text: "", must: true }]);
              }}
            >
              Add a requirement
            </button>
            {rows.length >= MAX_REQUIREMENTS && <span className="ml-3 text-muted">{MAX_REQUIREMENTS} is the most you can have.</span>}
          </li>
        </ul>
      </fieldset>

      {failed && (
        <p role="alert" className="mt-4 rounded-xl bg-bad-soft px-5 py-3 text-bad">
          The list couldn&apos;t be saved. Check your connection and try again.
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn" disabled={busy || (Boolean(onCancel) && !changed)}>
          {busy ? "Saving" : onCancel ? "Rank again" : `Score ${count} resumes`}
        </button>
        {onCancel && (
          <button type="button" className="btn-quiet" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
        {onCancel && <p className="text-muted">{!changed ? "Nothing changed yet." : rescoring ? `The AI will read all ${count} resumes again.` : "Scores will be worked out again. The AI doesn't need to read the resumes again."}</p>}
      </div>
    </form>
  );
}
