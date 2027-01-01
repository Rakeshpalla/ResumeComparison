import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/db";
import { buildVerdict } from "../../../../../lib/verdict";
import { buildDecisionSummary } from "../../../../../lib/decisionEngine";
import { aiEnhanceVerdict } from "../../../../../lib/ai/aiVerdict";
import { isClaudeEnabled } from "../../../../../lib/ai/claudeClient";
import { batchFailureMessage, EXTRACTION_ERROR_FIELD, toFailedDocument } from "../../../../../lib/extractionErrors";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: { sessionId: string } }
) {
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const session = await prisma.comparisonSession.findFirst({
    where: { id: params.sessionId, userId: user.id },
    include: {
      documents: {
        orderBy: { createdAt: "asc" },
        include: { extracted: { where: { name: EXTRACTION_ERROR_FIELD } } }
      }
    }
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const rowsMap = new Map<
    string,
    { key: string; displayName: string; values: Record<string, string> }
  >();

  // The side-by-side details are only useful for a small batch, and very large for a big one.
  const normalized =
    session.documents.length <= 25 ? await prisma.normalizedAttribute.findMany({ where: { sessionId: session.id } }) : [];
  for (const attribute of normalized) {
    const existing = rowsMap.get(attribute.key) || {
      key: attribute.key,
      displayName: attribute.displayName,
      values: {}
    };
    existing.values[attribute.documentId] = attribute.value;
    rowsMap.set(attribute.key, existing);
  }

  const rows = Array.from(rowsMap.values()).sort((a, b) =>
    a.displayName.localeCompare(b.displayName)
  );

  const failedDocuments = session.documents.filter((d) => d.status === "FAILED").map(toFailedDocument);
  if (session.status === "FAILED") {
    return NextResponse.json({
      status: session.status,
      error: batchFailureMessage(session.documents.length, failedDocuments),
      failedDocuments,
      documents: [],
      rows: []
    });
  }

  const documents = session.documents
    .filter((d) => d.status !== "FAILED")
    .map((doc) => ({ id: doc.id, filename: doc.filename }));

  // Rule-based baseline (always computed — used as fallback)
  const baseVerdict = buildVerdict(documents, rows);
  const baseDecision = buildDecisionSummary(documents, rows);

  // AI enhancement: enriches metric details and recommendation text
  // Gracefully falls back to rule-based if AI fails or key is missing
  let aiRan = false;
  let verdict = baseVerdict;
  let decision = baseDecision;

  // The results page passes ai=0: it shows the /rank scores, so it should not wait for this summary.
  if (isClaudeEnabled() && request.nextUrl.searchParams.get("ai") !== "0") {
    try {
      // Race AI against a 16s budget so the dashboard never blocks longer than that.
      const aiPromise = aiEnhanceVerdict(documents, rows, baseVerdict, baseDecision);
      const deadline = new Promise<null>((resolve) => setTimeout(() => resolve(null), 12_000));
      const aiResult = await Promise.race([aiPromise, deadline]);
      if (aiResult && aiResult.verdict.recommendation.detail !== baseVerdict.recommendation.detail) {
        verdict = aiResult.verdict;
        decision = aiResult.decision;
        aiRan = true;
      }
    } catch (err) {
      console.error("[compare] AI enhance threw, using rule-based verdict:", err instanceof Error ? err.message : err);
    }
  }

  return NextResponse.json({
    status: session.status,
    failedDocuments,
    aiPowered: aiRan,
    documents,
    rows,
    verdict,
    decision
  });
}
