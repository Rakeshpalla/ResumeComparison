import { prisma } from "../lib/db";
import { fetchObjectBuffer } from "./storage";
import { PdfParseExtractor } from "../extraction/pdfParseExtractor";
import { DocxMammothExtractor } from "../extraction/docxMammothExtractor";
import { displayNameForKey, normalizeAttributeName } from "./normalizationService";
import {
  EXTRACTION_ERROR_FIELD,
  ExtractionError,
  MIN_RESUME_TEXT_CHARS,
  type ExtractionErrorCode
} from "../lib/extractionErrors";
import type { ExtractedFieldInput } from "../extraction/engine";

const pdfExtractor = new PdfParseExtractor();
const docxExtractor = new DocxMammothExtractor();

function extractorForMimeType(mimeType: string) {
  if (mimeType === "application/pdf") return pdfExtractor;
  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return docxExtractor;
  }
  return null;
}

/** Run one step and tag any failure with the step's error code. */
async function step<T>(code: ExtractionErrorCode, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    throw new ExtractionError(code, { cause: err });
  }
}

/** Read a file's text. Throws ExtractionError with a specific code when it can't be used. */
export async function extractFields(buffer: Buffer, mimeType: string): Promise<ExtractedFieldInput[]> {
  const extractor = extractorForMimeType(mimeType);
  if (!extractor) throw new ExtractionError("UNSUPPORTED_TYPE");

  let fields: ExtractedFieldInput[];
  try {
    fields = await extractor.extract(buffer);
  } catch (err) {
    const isPassword = (err as { name?: string } | null)?.name === "PasswordException";
    throw new ExtractionError(isPassword ? "PASSWORD_PROTECTED" : "UNREADABLE_FILE", { cause: err });
  }

  const rawText = fields.find((f) => f.name === "__raw_text__")?.value ?? "";
  if (rawText.trim().length < MIN_RESUME_TEXT_CHARS) throw new ExtractionError("NO_TEXT");

  // Postgres rejects NUL characters, which some PDFs contain.
  return fields.map((f) => ({
    ...f,
    name: f.name.replace(/\u0000/g, ""),
    value: f.value.replace(/\u0000/g, "")
  }));
}

/** Read one document's text and save it, or save why it could not be read. */
export async function readAndSaveText(
  sessionId: string,
  document: { id: string; mimeType: string },
  getFile: () => Promise<Buffer>
): Promise<{ success: boolean }> {
  try {
    const buffer = await step("FILE_UNAVAILABLE", getFile);
    const fields = await extractFields(buffer, document.mimeType);

    const normalized = fields
      .filter((field) => !field.name.startsWith("__"))
      .map((field) => {
        const key = normalizeAttributeName(field.name);
        return {
          sessionId,
          documentId: document.id,
          key,
          displayName: displayNameForKey(key),
          value: field.value
        };
      });

    await step("SAVE_FAILED", async () => {
      await prisma.$transaction([
        prisma.extractedField.deleteMany({
          where: { documentId: document.id }
        }),
        prisma.normalizedAttribute.deleteMany({
          where: { documentId: document.id }
        }),
        prisma.extractedField.createMany({
          data: fields.map((field) => ({
            documentId: document.id,
            name: field.name,
            value: field.value,
            source: field.source
          }))
        })
      ]);

      if (normalized.length > 0) {
        await prisma.normalizedAttribute.createMany({ data: normalized });
      }

      await prisma.document.update({
        where: { id: document.id },
        data: { status: "EXTRACTED" }
      });
    });
    return { success: true };
  } catch (err) {
    const code = err instanceof ExtractionError ? err.code : "UNREADABLE_FILE";
    const cause = err instanceof ExtractionError ? err.cause : err;
    // Step and error type only: messages can quote file contents or personal data.
    console.error("[extract] document failed", {
      sessionId,
      documentId: document.id,
      mimeType: document.mimeType,
      step: code,
      errorType: cause instanceof Error ? cause.name : (cause as { name?: string } | undefined)?.name ?? "none"
    });
    await prisma
      .$transaction([
        prisma.extractedField.deleteMany({ where: { documentId: document.id } }),
        prisma.normalizedAttribute.deleteMany({ where: { documentId: document.id } }),
        prisma.extractedField.create({
          data: { documentId: document.id, name: EXTRACTION_ERROR_FIELD, value: code, source: "error" }
        }),
        prisma.document.update({ where: { id: document.id }, data: { status: "FAILED" } })
      ])
      .catch(() => undefined);
    return { success: false };
  }
}

export async function processSessionExtraction(sessionId: string) {
  const session = await prisma.comparisonSession.findUnique({
    where: { id: sessionId },
    include: { documents: true }
  });
  if (!session) {
    throw new Error("Session not found.");
  }

  await prisma.comparisonSession.update({
    where: { id: sessionId },
    data: { status: "PROCESSING" }
  });

  // Resumes are normally read during upload. Only files sent straight to storage are still waiting.
  const results = await Promise.all(
    session.documents.map((doc) =>
      doc.status === "UPLOADED"
        ? readAndSaveText(sessionId, doc, () => fetchObjectBuffer(doc.s3Key))
        : { success: doc.status === "EXTRACTED" }
    )
  );
  // One bad file must not sink the batch: two readable resumes are enough to compare.
  const readableCount = results.filter((r) => r.success).length;

  await prisma.comparisonSession.update({
    where: { id: sessionId },
    data: { status: readableCount >= 2 ? "COMPLETED" : "FAILED" }
  });
}

export function enqueueSessionExtraction(sessionId: string) {
  setTimeout(() => {
    processSessionExtraction(sessionId).catch(() => {
      prisma.comparisonSession
        .update({
          where: { id: sessionId },
          data: { status: "FAILED" }
        })
        .catch(() => undefined);
    });
  }, 0);
}
