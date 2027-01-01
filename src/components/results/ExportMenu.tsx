"use client";

import { useEffect, useRef, useState } from "react";
import type { ExportData } from "../../lib/exportResults";

const FORMATS = [
  { type: "xlsx", label: "Excel", hint: "Everyone, with scores and evidence", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  { type: "pdf", label: "PDF report", hint: "To share. Full details for the top 20", mime: "application/pdf" },
  { type: "csv", label: "CSV", hint: "For other hiring software", mime: "text/csv;charset=utf-8" }
] as const;

export function ExportMenu({ data }: { data: ExportData }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function save(format: (typeof FORMATS)[number]) {
    setOpen(false);
    setBusy(true);
    setMessage("");
    try {
      const { toCsv, toPdf, toXlsx } = await import("../../lib/exportResults");
      const content = format.type === "csv" ? toCsv(data) : format.type === "pdf" ? await toPdf(data) : await toXlsx(data);
      const url = URL.createObjectURL(new Blob([content as BlobPart], { type: format.mime }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `candidate-ranking-${data.date}.${format.type}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage(`${format.label} file downloaded.`);
    } catch {
      setMessage("The file couldn't be made. Please try again.");
    } finally {
      setBusy(false);
      button.current?.focus();
    }
  }

  return (
    <div ref={box} className="sm:relative">
      <button ref={button} type="button" className="btn-quiet" aria-expanded={open} aria-controls="export-formats" disabled={busy} onClick={() => setOpen((v) => !v)}>
        {busy ? "Making the file" : "Export results"}
      </button>
      {open && (
        <ul id="export-formats" className="absolute left-0 top-full z-20 mt-2 w-[18.125rem] max-w-[calc(100vw-40px)] overflow-hidden rounded-xl border border-field bg-white">
          {FORMATS.map((f) => (
            <li key={f.type} className="border-b border-rule last:border-0">
              <button type="button" className="block w-full px-4 py-3 text-left hover:bg-mint-light focus-visible:bg-mint-light" onClick={() => void save(f)}>
                <span className="block font-bold text-pine">{f.label}</span>
                <span className="block text-[0.9375rem] text-muted">{f.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className={message ? "mt-1 text-[0.9375rem] text-muted" : "sr-only"}>{message}</p>
    </div>
  );
}
