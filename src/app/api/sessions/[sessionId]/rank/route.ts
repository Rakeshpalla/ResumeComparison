import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/db";
import { checkRateLimit } from "../../../../../lib/rate-limit";
import { loadScores, savedChecklist } from "../../../../../services/scoreCache";
import { loadResumeTexts } from "../../../../../services/resumeText";
import { isInResume } from "../../../../../lib/quoteCheck";
import { sanitizePlainText } from "../../../../../lib/sanitize";
import { finishRanking } from "../../../../../lib/overallScore";
import { rankDocuments } from "../../../../../lib/multiDocRanking";
import { jobKeyFor, rankScored, scoreKeyFor } from "../../../../../lib/ai/aiRanking";
import { isClaudeEnabled } from "../../../../../lib/ai/claudeClient";

export const runtime = "nodejs";
export const maxDuration = 60;

async function handler(params: {
  request: NextRequest;
  sessionId: string;
  contextText?: string;
}) {
  const { request, sessionId, contextText } = params;
  const rateLimitRes = await checkRateLimit(request, "rank");
  if (rateLimitRes) return rateLimitRes;
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const session = await prisma.comparisonSession.findFirst({
    where: { id: sessionId, userId: user.id },
    include: {
      documents: {
        where: { status: { not: "FAILED" } },
        orderBy: { createdAt: "asc" },
        select: { id: true, filename: true }
      }
    }
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const docs = session.documents;
  if (docs.length < 2) {
    return NextResponse.json(
      { error: "Upload at least two documents to rank." },
      { status: 400 }
    );
  }

  const inputs = await loadResumeTexts(docs);

  // Hardcoded to HIRING lens for MVP
  const lens: "HIRING" = "HIRING";

  // The scores were made and saved by the score route, so opening the results again costs nothing.
  const context = contextText ?? "";
  const jobKey = jobKeyFor(context);
  const checklist = context ? (await savedChecklist(session.id, jobKey))?.requirements : [];
  const scores = isClaudeEnabled() && checklist ? await loadScores(session.id, scoreKeyFor(jobKey, checklist)) : new Map();
  const aiResult = rankScored({ docs, scores, checklist: checklist ?? [] });

  const usedAi = aiResult !== null;
  // Rule-based scoring is used only when AI scoring fails for the whole batch. The response says so
  // (scoringNotice), so it is never passed off as AI scoring.
  const jobUsed = aiResult?.jobUsed ?? Boolean(context.trim());
  const result = aiResult ?? finishRanking(rankDocuments({ lens, docs: inputs, contextText: context }).ranked, jobUsed);

  // Tell the page which quotes are really in the resume, so it never presents a paraphrase as one.
  const textById = new Map(inputs.map((d) => [d.id, d.normalizedText]));
  const ranked = result.ranked.map((candidate) => ({
    ...candidate,
    requirements: candidate.requirements?.map((q) => ({
      ...q,
      evidenceInResume: isInResume(q.evidence, textById.get(candidate.id) ?? "")
    })),
    dimensions: candidate.dimensions.map((d) => ({
      ...d,
      evidenceInResume: isInResume(d.evidenceSnippet, textById.get(candidate.id) ?? "")
    }))
  }));

  return NextResponse.json({
    status: session.status,
    lens,
    documentCount: docs.length,
    aiPowered: usedAi,
    scoringNotice: usedAi
      ? null
      : "AI scoring is unavailable right now, so these are simpler rule-based scores. Reload the page to try AI scoring again.",
    unscoredDocuments: aiResult?.unscored ?? [],
    contextUsed: jobUsed,
    contextKeywords: [],
    recommendation: result.recommendation,
    ranked
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: { sessionId: string } }
) {
  return handler({ request, sessionId: params.sessionId });
}

export async function POST(
  request: NextRequest,
  { params }: { params: { sessionId: string } }
) {
  const body = (await request.json().catch(() => null)) as
    | { contextText?: unknown }
    | null;
  const raw = typeof body?.contextText === "string" ? body.contextText : "";
  const contextText = sanitizePlainText(raw, 50000);
  return handler({ request, sessionId: params.sessionId, contextText });
}

