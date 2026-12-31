import { prisma } from "../lib/db";
import type { StrictDocumentInput } from "../lib/strictDecisionComparison";

/** The saved text of these resumes, in the order given. */
export async function loadResumeTexts(documents: { id: string; filename: string }[]): Promise<StrictDocumentInput[]> {
  const read = async (name: string, ids: string[]) =>
    ids.length === 0
      ? []
      : prisma.extractedField.findMany({ where: { documentId: { in: ids }, name }, select: { documentId: true, value: true } });

  const texts = new Map<string, string>();
  for (const row of await read("__normalized_text__", documents.map((d) => d.id))) texts.set(row.documentId, row.value.trim());
  // Older uploads can lack the tidied text, so fall back to the raw text for those only.
  for (const row of await read("__raw_text__", documents.filter((d) => !texts.get(d.id)).map((d) => d.id))) {
    texts.set(row.documentId, row.value.trim());
  }
  return documents.map((d) => ({ id: d.id, filename: d.filename, normalizedText: texts.get(d.id) ?? "", attributes: [] }));
}
