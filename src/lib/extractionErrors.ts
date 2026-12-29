/** Why a single resume could not be read. Stored on the document so every page can name it. */
export type ExtractionErrorCode =
  | "UNSUPPORTED_TYPE"
  | "FILE_UNAVAILABLE"
  | "PASSWORD_PROTECTED"
  | "UNREADABLE_FILE"
  | "NO_TEXT"
  | "SAVE_FAILED";

/** Resumes with less readable text than this cannot be scored honestly (usually scans). */
export const MIN_RESUME_TEXT_CHARS = 40;

/** Internal extracted-field name that holds the failure code (no schema change needed). */
export const EXTRACTION_ERROR_FIELD = "__error__";

const REASONS: Record<ExtractionErrorCode, string> = {
  UNSUPPORTED_TYPE: "This file type isn't supported. Upload a PDF or DOCX.",
  FILE_UNAVAILABLE: "We couldn't load the uploaded file from storage. Please try again.",
  PASSWORD_PROTECTED: "The file is password-protected. Remove the password and upload it again.",
  UNREADABLE_FILE: "The file is damaged or isn't a valid document. Re-export it as a PDF or DOCX and upload it again.",
  NO_TEXT:
    "Little or no readable text was found, so it is probably a scan or an image. Upload a text-based PDF or DOCX.",
  SAVE_FAILED: "We read the file but couldn't save the result. Please try again."
};

/** Failures on our side, where trying again can help. */
const TEMPORARY: ReadonlySet<string> = new Set(["FILE_UNAVAILABLE", "SAVE_FAILED"]);

export class ExtractionError extends Error {
  readonly cause?: unknown;
  constructor(public readonly code: ExtractionErrorCode, options?: { cause?: unknown }) {
    super(code);
    this.cause = options?.cause;
    this.name = "ExtractionError";
  }
}

export type FailedDocument = {
  id: string;
  filename: string;
  code: string;
  reason: string;
  temporary: boolean;
};

export function toFailedDocument(doc: {
  id: string;
  filename: string;
  extracted: { name: string; value: string }[];
}): FailedDocument {
  const code = doc.extracted.find((f) => f.name === EXTRACTION_ERROR_FIELD)?.value ?? "UNKNOWN";
  return {
    id: doc.id,
    filename: doc.filename,
    code,
    reason: REASONS[code as ExtractionErrorCode] ?? "The file could not be read. Please upload it again.",
    temporary: TEMPORARY.has(code)
  };
}

/** One sentence for the whole batch when fewer than two resumes are usable. */
export function batchFailureMessage(total: number, failed: FailedDocument[]): string {
  const readable = total - failed.length;
  const details = failed
    .slice(0, 5)
    .map((f) => `${f.filename}: ${f.reason}`)
    .join(" ");
  const more = failed.length > 5 ? ` (and ${failed.length - 5} more)` : "";
  return `A comparison needs at least 2 readable resumes, but only ${readable} of ${total} could be read. ${details}${more}`;
}
