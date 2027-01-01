"use client";

import { useEffect, useRef, useState } from "react";
import { trackUpload } from "../../../lib/analytics-events";
import { MAX_FILE_MB, MAX_RESUMES as MAX_FILES } from "../../../lib/limits";
import { runPool } from "../../../lib/pool";

type UploadStatus = "idle" | "uploading" | "processing" | "complete" | "error";

type Item = {
  id: number;
  file: File;
  /** Why this file can't be ranked, and how to fix it. */
  problem?: string;
  state: "ready" | "uploading" | "uploaded" | "failed";
};

/** Files sent at the same time, and how often one is tried again after a dropped connection or a busy server. */
const UPLOAD_LANES = 5;
const UPLOAD_TRIES = 3;
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
};
const ALLOWED_TYPES = new Set(Object.values(TYPE_BY_EXTENSION));

/** Some browsers don't recognise Word files and leave the type blank. Fill it in from the name. */
function withType(file: File): File {
  const type = TYPE_BY_EXTENSION[file.name.split(".").pop()!.toLowerCase()];
  const unknown = !file.type || file.type === "application/octet-stream";
  return unknown && type ? new File([file], file.name, { type, lastModified: file.lastModified }) : file;
}

function problemWith(file: File): string | undefined {
  if (file.size === 0) return "This file is empty. Export it again and replace it.";
  if (ALLOWED_TYPES.has(file.type)) {
    return file.size > MAX_FILE_MB * 1024 * 1024
      ? `This file is over ${MAX_FILE_MB} MB. Save a smaller version and replace it.`
      : undefined;
  }
  if (file.type.startsWith("image/")) return "Photos can't be read. Use a PDF or Word file.";
  if (/\.doc$/i.test(file.name)) return "This is an old Word format. Save it as .docx or PDF.";
  return "This file type can't be read. Use a PDF or Word (.docx) file.";
}

const extension = (name: string) => (name.includes(".") ? name.split(".").pop()!.slice(0, 4).toUpperCase() : "FILE");
const plural = (n: number) => `${n} resume${n === 1 ? "" : "s"}`;

class UploadServerError extends Error {}

/** Read an error message from a response that may not be JSON (e.g. the host's own error pages). */
async function errorFrom(response: Response, fallback: string): Promise<string> {
  if (response.status === 413) return "The file is too large to upload. Try a smaller version (under 4 MB).";
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error || fallback;
}

export default function UploadPage() {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [isUploaded, setIsUploaded] = useState(false);
  const [contextText, setContextText] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nextId = useRef(0);
  const replacingId = useRef<number | null>(null);

  const busy = status === "uploading" || status === "processing" || status === "complete";
  const usable = items.filter((i) => !i.problem);
  const uploadedCount = usable.filter((i) => i.state !== "uploading" && i.state !== "ready").length;

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem("uploadContextText") || "";
      if (stored.trim().length > 0) {
        setContextText(stored);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      const trimmed = contextText.trim();
      if (!trimmed) window.sessionStorage.removeItem("uploadContextText");
      else window.sessionStorage.setItem("uploadContextText", trimmed);
    } catch {
      // ignore
    }
  }, [contextText]);

  function openFilePicker(replaceId: number | null = null) {
    replacingId.current = replaceId;
    fileInputRef.current?.click();
  }

  /** The list changed, so the next ranking must start a new batch. */
  function resetFlow() {
    setError(null);
    setStatus("idle");
    sessionIdRef.current = null;
    setIsUploaded(false);
  }

  function changeItems(change: (prev: Item[]) => Item[]) {
    resetFlow();
    setItems((prev) => change(prev).map((i) => ({ ...i, state: "ready" as const })));
  }

  function addFiles(files: File[]) {
    if (files.length === 0 || busy) return;
    const replaceId = replacingId.current;
    replacingId.current = null;
    const added = files.map(withType).map((file) => ({ id: nextId.current++, file, problem: problemWith(file), state: "ready" as const }));
    changeItems((prev) => {
      const kept = prev.filter((i) => i.id !== replaceId);
      const isNew = (a: Item) =>
        !kept.some((i) => i.file.name === a.file.name && i.file.size === a.file.size);
      return [...kept, ...added.filter(isNew)];
    });
  }

  async function uploadSelectedFiles() {
    setError(null);
    const selectedFiles = usable.map((i) => i.file);
    const setItemState = (index: number, state: Item["state"]) => {
      const { id } = usable[index];
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, state } : i)));
    };

    setStatus("uploading");
    try {
      let sessionResponse = await fetch("/api/sessions", { method: "POST", credentials: "include" });
      if (sessionResponse.status === 401) {
        const guestRes = await fetch("/api/auth/guest", { method: "POST", credentials: "include" });
        if (!guestRes.ok) {
          setError(
            guestRes.status === 429
              ? "Too many new sessions were started from your network. Wait a few minutes, then try again."
              : "We couldn't start a session. Please try again."
          );
          setStatus("error");
          return false;
        }
        sessionResponse = await fetch("/api/sessions", { method: "POST", credentials: "include" });
      }
      if (sessionResponse.status === 401) {
        setError("Session expired. Please try again.");
        setStatus("error");
        return false;
      }
      if (!sessionResponse.ok) {
        const body = await sessionResponse.json();
        throw new Error(body.error || "Failed to create session.");
      }
      const sessionData = await sessionResponse.json();
      const currentSessionId = sessionData.sessionId as string;
      sessionIdRef.current = currentSessionId;

      const trimmedContext = contextText.trim();
      if (trimmedContext.length > 0) {
        try {
          window.localStorage.setItem(`jdText:${currentSessionId}`, trimmedContext);
        } catch {
          // ignore
        }
      }

      setItems((prev) => prev.map((i) => (i.problem ? i : { ...i, state: "ready" as const })));

      const uploadOne = async (file: File, index: number) => {
        setItemState(index, "uploading");
        const uploadId = crypto.randomUUID();
        const send = () => {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("uploadId", uploadId);
          return fetch(`/api/sessions/${currentSessionId}/documents/upload`, {
            method: "POST",
            credentials: "include",
            body: formData
          });
        };
        let uploadResponse: Response | null = null;
        for (let attempt = 1; uploadResponse === null; attempt++) {
          const lastTry = attempt === UPLOAD_TRIES;
          try {
            const response = await send();
            if (response.status < 500 || lastTry) uploadResponse = response;
          } catch (err) {
            if (lastTry) throw err;
          }
          if (uploadResponse === null) await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
        }

        if (uploadResponse.status === 401) {
          window.location.href = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload";
          throw new Error("Unauthorized");
        }
        if (!uploadResponse.ok) {
          throw new UploadServerError(await errorFrom(uploadResponse, "The upload failed. Please try again."));
        }

        const data = await uploadResponse.json();
        setItemState(index, "uploaded");
        return { id: data.documentId as string, filename: file.name };
      };

      // A few at a time, so a large batch doesn't flood the connection.
      // One rejected file must not stop the others, as long as two are left to compare.
      const results: { id: string; filename: string }[] = [];
      const rejected: { filename: string; error: unknown }[] = [];
      await runPool(selectedFiles, UPLOAD_LANES, async (file, index) => {
        try {
          results.push(await uploadOne(file, index));
        } catch (uploadError) {
          setItemState(index, "failed");
          rejected.push({ filename: file.name, error: uploadError });
        }
      });
      if (rejected.length > 0 && results.length < 2) {
        const serverRejection = rejected.find((r) => r.error instanceof UploadServerError);
        if (!serverRejection) throw rejected[0].error;
        const { filename, error: reason } = serverRejection;
        throw new UploadServerError(`${filename}: ${(reason as Error).message}`);
      }
      try {
        // The results page names these alongside files that could not be read.
        window.sessionStorage.setItem(
          `uploadFailures:${currentSessionId}`,
          JSON.stringify(
            rejected.map((r) => ({
              filename: r.filename,
              reason:
                r.error instanceof UploadServerError
                  ? r.error.message
                  : "The upload didn't finish. Check your connection and upload it again."
            }))
          )
        );
      } catch {
        // ignore
      }
      setIsUploaded(true);

      trackUpload(selectedFiles.length, contextText.trim().length > 0);

      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unexpected error.";
      const isNetworkLevelError =
        !(err instanceof UploadServerError) &&
        (msg === "Failed to fetch" ||
          msg.includes("network") ||
          msg.includes("abort") ||
          msg.includes("Load failed") ||
          msg.includes("ECONNRESET") ||
          msg.includes("connection"));
      setError(
        isNetworkLevelError
          ? (process.env.NODE_ENV === "production"
              ? "The upload didn't reach us. Check your internet connection and try again, or add fewer files at once."
              : "Upload failed (connection reset or network error). Ensure Docker is running and MinIO is up (run: docker compose up -d). Try again or use fewer/smaller files.")
          : msg
      );
      setStatus("error");
      return false;
    }
  }

  async function generateInsights() {
    setError(null);
    const id = sessionIdRef.current;
    if (!id) {
      setError("Add your resumes first.");
      return false;
    }
    setStatus("processing");
    try {
      const processResponse = await fetch(`/api/sessions/${id}/process`, {
        method: "POST"
      });
      if (processResponse.status === 401) {
        window.location.href = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload";
        return false;
      }
      const body = await processResponse.json().catch(() => ({}));
      if (!processResponse.ok) {
        throw new Error(
          body.error ||
            (processResponse.status === 504
              ? "Reading the resumes took too long. Try again in two minutes, or use fewer files."
              : "Something went wrong while reading the resumes. Please try again.")
        );
      }
      if (body.status === "FAILED") {
        throw new Error(body.error || "The resumes could not be read. Please try again.");
      }
      setStatus("complete");
      try {
        // The text now belongs to this batch's results. The next batch starts blank.
        window.sessionStorage.removeItem("uploadContextText");
      } catch {
        // ignore
      }
      window.location.replace(`/compare/${id}`);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
      setStatus("error");
      return false;
    }
  }

  const generatingRef = useRef(false);
  async function runGenerateInsights() {
    // Guard against double-click race: state updates lag the click,
    // so a fast second click can fire before `status` flips.
    if (generatingRef.current) return;
    generatingRef.current = true;
    try {
      setError(null);
      if (usable.length < 2 || usable.length > MAX_FILES) return;
      if (!isUploaded || !sessionIdRef.current) {
        const ok = await uploadSelectedFiles();
        if (!ok) return;
      }
      await generateInsights();
    } finally {
      generatingRef.current = false;
    }
  }

  const summary =
    status === "uploading"
      ? { title: `Uploading: ${uploadedCount} of ${usable.length} done`, detail: "Keep this page open." }
      : status === "processing" || status === "complete"
        ? { title: `Reading ${plural(usable.length)}`, detail: "Next we score them. Large batches take a few minutes." }
        : usable.length === 0
          ? { title: "No resumes yet", detail: "Add at least two to rank them." }
          : usable.length === 1
            ? { title: "1 resume ready", detail: "Add at least one more to rank them." }
            : usable.length > MAX_FILES
              ? { title: `${usable.length} resumes added`, detail: `The limit is ${MAX_FILES}. Remove ${usable.length - MAX_FILES} to continue.` }
              : { title: `${usable.length} resumes ready`, detail: "They'll be stored and sent to our AI provider for scoring." };

  // Files that need attention come first, so they can't be missed in a long list.
  const listed = [...items.filter((i) => i.problem), ...usable];

  function pillFor(item: Item) {
    if (item.problem) return { label: "Not added", tone: "bg-bad-soft text-bad" };
    if (item.state === "failed") return { label: "Not uploaded", tone: "bg-bad-soft text-bad" };
    if (item.state === "uploading") return { label: "Uploading", tone: "animate-pulse bg-warn-soft text-warn" };
    if (status === "processing" || status === "complete") return { label: "Reading", tone: "animate-pulse bg-warn-soft text-warn" };
    if (item.state === "uploaded") return { label: "Uploaded", tone: "bg-ok-soft text-ok" };
    if (status === "uploading") return { label: "Waiting", tone: "bg-sand text-muted" };
    return { label: "Ready", tone: "bg-ok-soft text-ok" };
  }

  return (
    <div>
      <h1 className="title">Rank resumes</h1>
      <p className="mt-2 text-[1.1875rem] text-muted">Paste the job, add the resumes, and see who to read first.</p>

      <div className="mt-7 grid gap-5 lg:grid-cols-[1fr_1.15fr] lg:gap-6">
        <section className="flex flex-col rounded-2xl bg-white p-5 md:p-7">
          <h2 className="subheading">
            <label htmlFor="job-description">Job description</label>
          </h2>
          <p id="job-hint" className="text-muted">Optional, but only then can we check resumes against the job.</p>
          <textarea
            id="job-description"
            aria-describedby="job-hint"
            autoComplete="off"
            className="input mt-3.5 min-h-[10.625rem] flex-1 resize-y lg:min-h-[21.25rem]"
            value={contextText}
            placeholder="Paste the job description or your must-haves"
            onChange={(e) => setContextText(e.target.value)}
            disabled={busy}
          />
        </section>

        <section className="rounded-2xl bg-white p-5 md:p-7" aria-labelledby="resumes-heading">
          <h2 id="resumes-heading" className="subheading">Resumes</h2>
          <p className="text-muted">2 to {MAX_FILES} PDF or Word files, up to {MAX_FILE_MB} MB each.</p>

          <input
            id="resume-file-input"
            ref={fileInputRef}
            className="hidden"
            type="file"
            aria-label="Resume files"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            multiple
            onChange={(event) => {
              addFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
            disabled={busy}
          />
          <div
            className={`mt-3.5 rounded-xl border-2 border-dashed px-5 py-6 text-center ${isDragging ? "border-brand bg-mint" : "border-[#5E9C87] bg-mint-light"} ${busy ? "opacity-60" : ""}`}
            onDragEnter={(e) => {
              e.preventDefault();
              if (!busy) setIsDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy) setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              replacingId.current = null;
              addFiles(Array.from(e.dataTransfer?.files ?? []));
            }}
          >
            <p className="text-[1.1875rem] font-bold text-pine">{isDragging ? "Drop them now" : "Drop resumes here"}</p>
            <button type="button" className="btn-quiet mt-3" onClick={() => openFilePicker()} disabled={busy}>
              Choose files
            </button>
          </div>

          {items.length > 0 && (
            <div className="mt-4 flex items-baseline justify-between gap-3 border-b border-rule pb-2">
              <p className="font-bold">{items.length === 1 ? "1 file added" : `${items.length} files added`}</p>
              {!busy && (
                <button type="button" className="link py-2" onClick={() => changeItems(() => [])}>
                  Remove all
                </button>
              )}
            </div>
          )}
          {items.length > 0 && (
            <ul className="max-h-[27.5rem] overflow-y-auto pr-1" aria-label="Added files" tabIndex={0}>
              {listed.map((item) => {
                const pill = pillFor(item);
                const ext = extension(item.file.name);
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-rule py-3 last:border-0">
                    <span
                      aria-hidden="true"
                      className={`grid h-[2.875rem] w-[2.375rem] shrink-0 place-items-center rounded text-[11px] font-extrabold ${item.problem ? "bg-sand-dark text-muted" : ext === "DOCX" ? "bg-[#D9E6F5] text-[#1E4468]" : "bg-peach text-bad"}`}
                    >
                      {ext}
                    </span>
                    <span className="min-w-0 flex-1 basis-32">
                      <span className="block break-words font-bold leading-snug [overflow-wrap:anywhere]">{item.file.name}</span>
                      {item.problem && <span className="block text-bad">{item.problem}</span>}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className={`pill ${pill.tone}`}>{pill.label}</span>
                      {!busy && (
                        <button
                          type="button"
                          className="link py-2"
                          aria-label={`${item.problem ? "Replace" : "Remove"} ${item.file.name}`}
                          onClick={() =>
                            item.problem ? openFilePicker(item.id) : changeItems((prev) => prev.filter((i) => i.id !== item.id))
                          }
                        >
                          {item.problem ? "Replace" : "Remove"}
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {error && (
        <div role="alert" className="mt-5 rounded-xl bg-bad-soft px-5 py-4">
          <p className="font-bold text-bad">We couldn&apos;t rank these resumes</p>
          <p className="mt-0.5 break-words">{error}</p>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-5 rounded-2xl bg-pine px-5 py-5 text-mint md:flex-row md:items-center md:justify-between md:px-7 lg:mt-6">
        <div role="status">
          <p className="text-xl font-bold text-white">{summary.title}</p>
          <p>{summary.detail}</p>
        </div>
        <button
          type="button"
          className="btn min-h-[3.25rem] !bg-mark px-7 text-lg !text-pine enabled:hover:!bg-white"
          onClick={() => void runGenerateInsights()}
          disabled={busy || usable.length < 2 || usable.length > MAX_FILES}
        >
          {status === "uploading"
            ? "Uploading"
            : busy
              ? "Reading"
              : usable.length < 2
                ? "Rank these resumes"
                : `Rank these ${usable.length} resumes`}
        </button>
      </div>
    </div>
  );
}
