import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/db";
import { checkDailyAiLimit, checkRateLimit } from "../../../../../lib/rate-limit";
import { sanitizePlainText } from "../../../../../lib/sanitize";
import { SCORE_GROUP_SIZE } from "../../../../../lib/limits";
import { isClaudeEnabled } from "../../../../../lib/ai/claudeClient";
import { AI_DEADLINE_MS, jobKeyFor, scoreKeyFor, scoreOneResume } from "../../../../../lib/ai/aiRanking";
import { findScored, getChecklist, saveScore } from "../../../../../services/scoreCache";
import { loadResumeTexts } from "../../../../../services/resumeText";

export const runtime = "nodejs";
// AI scoring with retries can take up to ~50s.
export const maxDuration = 60;

const bodySchema = z.object({
  contextText: z.string().catch(""),
  /** Leave out to ask which resumes still need a score, without scoring any. */
  documentIds: z.array(z.string()).min(1).max(SCORE_GROUP_SIZE).optional()
});

/**
 * Score one small group of resumes and save each score as it arrives. A large batch is many of these
 * requests, so no request runs out of time and an interrupted batch carries on where it stopped.
 */
export async function POST(request: NextRequest, { params }: { params: { sessionId: string } }) {
  const started = Date.now();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { documentIds } = parsed.data;
  const rateLimitRes = await checkRateLimit(request, "score");
  if (rateLimitRes) return rateLimitRes;
  const user = await getUserFromRequest(request);
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const session = await prisma.comparisonSession.findFirst({
    where: { id: params.sessionId, userId: user.id },
    select: {
      id: true,
      documents: {
        where: { status: "EXTRACTED", ...(documentIds ? { id: { in: documentIds } } : {}) },
        orderBy: { createdAt: "asc" },
        select: { id: true, filename: true }
      }
    }
  });
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  // Without an AI key there is nothing to wait for: the ranking uses the rules.
  if (!isClaudeEnabled()) return NextResponse.json({ pending: [] });

  const contextText = sanitizePlainText(parsed.data.contextText, 50000);
  const jobKey = jobKeyFor(contextText);
  const checklist = (await getChecklist(session.id, jobKey, contextText))?.requirements;
  if (!checklist) return NextResponse.json({ pending: session.documents.map((d) => d.id) });
  const scoreKey = scoreKeyFor(jobKey, checklist);
  const scored = await findScored(session.id, scoreKey);
  const pending = session.documents.filter((d) => !scored.has(d.id));
  if (!documentIds || pending.length === 0) return NextResponse.json({ pending: pending.map((d) => d.id) });

  const dailyLimitRes = await checkDailyAiLimit(pending.length);
  if (dailyLimitRes) return dailyLimitRes;

  const left = new Set(pending.map((d) => d.id));
  const work = Promise.all(
    (await loadResumeTexts(pending)).map(async (doc) => {
      try {
        const score = await scoreOneResume(doc, contextText, checklist);
        if (!score) return;
        await saveScore(doc.id, scoreKey, score);
        left.delete(doc.id);
      } catch (err) {
        console.error("[score] failed", { documentId: doc.id, errorType: err instanceof Error ? err.name : "unknown" });
      }
    })
  );
  // Backstop: scoring enforces its own deadline, but loading the resumes and saving the scores can add to it.
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, AI_DEADLINE_MS + 3_000 - (Date.now() - started)))]);
  return NextResponse.json({ pending: [...left] });
}
