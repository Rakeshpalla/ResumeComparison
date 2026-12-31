import { prisma } from "../lib/db";
import { readJobRequirements, type SavedScore } from "../lib/ai/aiRanking";
import type { JobRequirement } from "../lib/overallScore";

/** Internal extracted-field name for a saved AI score (no schema change needed). */
const AI_SCORE_FIELD = "__ai_score__";
/** Checklists are kept with the batch's first document: the AI's suggestion, and the version the recruiter approved. */
const SUGGESTED_FIELD = "__job_requirements__";
const CONFIRMED_FIELD = "__job_checklist__";

export type Checklist = { requirements: JobRequirement[]; confirmed: boolean };

async function saveChecklist(sessionId: string, name: string, jobKey: string, list: JobRequirement[]) {
  const first = await prisma.document.findFirst({
    where: { sessionId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true }
  });
  if (first) await prisma.extractedField.create({ data: { documentId: first.id, name, source: jobKey, value: JSON.stringify(list) } });
}

/** The checklist saved for this job, if any. The approved version wins over the suggestion. */
export async function savedChecklist(sessionId: string, jobKey: string): Promise<Checklist | null> {
  const rows = await prisma.extractedField.findMany({
    where: { document: { sessionId }, name: { in: [SUGGESTED_FIELD, CONFIRMED_FIELD] }, source: jobKey },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { name: true, value: true }
  });
  // The newest approval counts. If two suggestions were saved at the same moment, everyone uses the first.
  const approved = rows.filter((r) => r.name === CONFIRMED_FIELD).pop();
  const row = approved ?? rows[0];
  return row ? { requirements: JSON.parse(row.value) as JobRequirement[], confirmed: Boolean(approved) } : null;
}

/** The saved checklist, or a new suggestion read from the job description. Null when the AI fails. */
export async function getChecklist(sessionId: string, jobKey: string, contextText: string): Promise<Checklist | null> {
  if (!contextText.trim()) return { requirements: [], confirmed: true };
  const saved = await savedChecklist(sessionId, jobKey);
  if (saved) return saved;
  const list = await readJobRequirements(contextText);
  if (!list) return null;
  await saveChecklist(sessionId, SUGGESTED_FIELD, jobKey, list);
  return savedChecklist(sessionId, jobKey);
}

export const confirmChecklist = (sessionId: string, jobKey: string, list: JobRequirement[]) =>
  saveChecklist(sessionId, CONFIRMED_FIELD, jobKey, list);

/** Which of a session's readable resumes already have an AI score for this job and checklist. Reads no resume text. */
export async function findScored(sessionId: string, scoreKey: string): Promise<Set<string>> {
  const rows = await prisma.extractedField.findMany({
    where: { document: { sessionId }, name: AI_SCORE_FIELD, source: scoreKey },
    select: { documentId: true }
  });
  return new Set(rows.map((r) => r.documentId));
}

export async function loadScores(sessionId: string, scoreKey: string): Promise<Map<string, SavedScore>> {
  const rows = await prisma.extractedField.findMany({
    where: { document: { sessionId }, name: AI_SCORE_FIELD, source: scoreKey },
    select: { documentId: true, value: true }
  });
  return new Map(rows.map((r) => [r.documentId, JSON.parse(r.value) as SavedScore]));
}

export async function saveScore(documentId: string, scoreKey: string, score: SavedScore) {
  await prisma.extractedField.create({
    data: { documentId, name: AI_SCORE_FIELD, source: scoreKey, value: JSON.stringify(score).replace(/\\u0000/g, "") }
  });
}
