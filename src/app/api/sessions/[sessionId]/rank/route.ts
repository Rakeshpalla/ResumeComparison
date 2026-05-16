import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/db";
import { sanitizePlainText } from "../../../../../lib/sanitize";
import { decideLensForMany, rankDocuments } from "../../../../../lib/multiDocRanking";
import type { StrictDocumentInput } from "../../../../../lib/strictDecisionComparison";
import { aiRankDocuments } from "../../../../../lib/ai/aiRanking";
import { isAiEnabled } from "../../../../../lib/ai/geminiClient";

export const runtime = "nodejs";

function buildAttributesForSession(params: {
  normalized: { documentId: string; key: string; displayName: string; value: string }[];
  documentIds: string[];
}) {
  const { normalized, documentIds } = params;
  const selected = new Set(documentIds);
  const rowsMap = new Map<
    string,
    { key: string; displayName: string; values: Record<string, string> }
  >();

  for (const attribute of normalized) {
    if (!selected.has(attribute.documentId)) continue;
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

  const attributesFor = (documentId: string) =>
    rows
      .map((row) => ({
        key: row.key,
        displayName: row.displayName,
        value: row.values[documentId] ?? ""
      }))
      .filter((item) => item.value.trim().length > 0);

  return { attributesFor };
}

function textFor(doc: { extracted: { name: string; value: string }[] }) {
  const normalized = doc.extracted.find((field) => field.name === "__normalized_text__")?.value;
  const raw = doc.extracted.find((field) => field.name === "__raw_text__")?.value;
  return (normalized || raw || "").trim();
}

async function handler(params: {
  request: NextRequest;
  sessionId: string;
  contextText?: string;
}) {
  const { request, sessionId, contextText } = params;
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const session = await prisma.comparisonSession.findFirst({
    where: { id: sessionId, userId: user.id },
    include: {
      documents: {
        orderBy: { createdAt: "asc" },
        include: { extracted: true }
      },
      normalized: true
    }
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const docs = session.documents.slice(0, 25);
  if (docs.length < 2) {
    return NextResponse.json(
      { error: "Upload at least two documents to rank." },
      { status: 400 }
    );
  }

  const { attributesFor } = buildAttributesForSession({
    normalized: session.normalized,
    documentIds: docs.map((d) => d.id)
  });

  const inputs: StrictDocumentInput[] = docs.map((doc) => ({
    id: doc.id,
    filename: doc.filename,
    normalizedText: textFor(doc),
    attributes: attributesFor(doc.id)
  }));

  // Hardcoded to HIRING lens for MVP
  const lens: "HIRING" = "HIRING";

  // Always compute the rule-based result first — it's instant and is our floor.
  // Then race AI against an 18-second budget; if AI wins, use it. Otherwise the
  // user gets rule-based results immediately (fast) and AI runs in background
  // (cached by client-side polling but not implemented here yet).
  const ruleResult = rankDocuments({ lens, docs: inputs, contextText: contextText ?? "" });
  const ruleFallback = { ranked: ruleResult.ranked, recommendation: ruleResult.recommendation };

  const AI_BUDGET_MS = 12_000;
  let aiResult: Awaited<ReturnType<typeof aiRankDocuments>> = null;
  if (isAiEnabled()) {
    try {
      const aiPromise = aiRankDocuments({ docs: inputs, contextText: contextText ?? "" });
      const deadline = new Promise<null>((resolve) => setTimeout(() => resolve(null), AI_BUDGET_MS));
      aiResult = await Promise.race([aiPromise, deadline]);
    } catch (err) {
      console.error("[rank] AI ranking threw, falling back to rule-based:", err instanceof Error ? err.message : err);
      aiResult = null;
    }
  }

  const usedAi = aiResult !== null;
  const result = aiResult ?? ruleFallback;

  return NextResponse.json({
    status: session.status,
    lens,
    documentCount: docs.length,
    aiPowered: usedAi,
    contextUsed: Boolean(contextText?.trim()),
    contextKeywords: [],
    recommendation: result.recommendation,
    ranked: result.ranked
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

