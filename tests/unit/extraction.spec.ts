import { test, expect } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { extractFields } from "../../src/services/extractionService";
import { batchFailureMessage, toFailedDocument } from "../../src/lib/extractionErrors";

const PDF = "application/pdf";
const TEXT = "Alex Fictional, Product Manager. Led a team of 6 and raised conversion by 12% in 2024.";

async function makePdf(text: string | null, useObjectStreams = false) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  if (text) page.drawText(text, { x: 40, y: 740, size: 10, font: await pdf.embedFont(StandardFonts.Helvetica) });
  else page.drawRectangle({ x: 40, y: 400, width: 300, height: 300 });
  return pdf.save({ useObjectStreams });
}

/** Put bytes at a non-zero offset in shared memory, which is where Node puts small files. */
function pooled(bytes: Uint8Array) {
  const shared = new ArrayBuffer(bytes.length + 512);
  const buffer = Buffer.from(shared, 256, bytes.length);
  buffer.set(bytes);
  return buffer;
}

for (const objectStreams of [false, true]) {
  test(`small PDFs are read every time (object streams: ${objectStreams})`, async () => {
    // Regression: production failed with "bad XRef entry" on valid PDFs of about 1 KB.
    for (let i = 0; i < 20; i++) {
      Buffer.from("x".repeat(8 + i * 24)); // move Node's shared pool to a new offset
      const fields = await extractFields(pooled(await makePdf(`${TEXT} Copy ${i}.`, objectStreams)), PDF);
      expect(fields.find((f) => f.name === "__raw_text__")?.value).toContain(`Copy ${i}.`);
    }
  });
}

test("a corrupt PDF is reported as unreadable", async () => {
  await expect(extractFields(Buffer.from("%PDF-1.4\ngarbage"), PDF)).rejects.toMatchObject({
    code: "UNREADABLE_FILE"
  });
});

test("a corrupt DOCX is reported as unreadable", async () => {
  const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  await expect(extractFields(Buffer.from("PK\u0003\u0004garbage"), mime)).rejects.toMatchObject({
    code: "UNREADABLE_FILE"
  });
});

test("a PDF with no text is reported as a likely scan", async () => {
  await expect(extractFields(Buffer.from(await makePdf(null)), PDF)).rejects.toMatchObject({ code: "NO_TEXT" });
});

test("the batch message names the failed file and the reason", () => {
  const failed = toFailedDocument({
    id: "1",
    filename: "scan.pdf",
    extracted: [{ name: "__error__", value: "NO_TEXT" }]
  });
  const message = batchFailureMessage(2, [failed]);
  expect(message).toContain("only 1 of 2");
  expect(message).toContain("scan.pdf");
  expect(message).toContain("scan or an image");
});
