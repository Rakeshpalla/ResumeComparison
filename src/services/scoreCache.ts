import { prisma } from "../lib/db";

/** Internal extracted-field name for a saved AI score (no schema change needed). */
const AI_SCORE_FIELD = "__ai_score__";

/** Saved AI answers for these resumes, by the hash of exactly what the AI was asked. */
export async function loadScores(documentIds: string[]): Promise<Map<string, string>> {
  const rows = await prisma.extractedField.findMany({
    where: { documentId: { in: documentIds }, name: AI_SCORE_FIELD },
    select: { source: true, value: true }
  });
  return new Map(rows.map((r) => [r.source, r.value]));
}

export async function saveScores(scores: { documentId: string; key: string; value: string }[]) {
  if (scores.length === 0) return;
  await prisma.extractedField.createMany({
    data: scores.map((s) => ({
      documentId: s.documentId,
      name: AI_SCORE_FIELD,
      source: s.key,
      value: s.value.replace(/\u0000/g, "")
    }))
  });
}
