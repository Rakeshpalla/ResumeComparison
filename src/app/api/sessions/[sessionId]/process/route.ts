import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/db";
import { processSessionExtraction } from "../../../../../services/extractionService";
import { checkRateLimit } from "../../../../../lib/rate-limit";
import { batchFailureMessage, EXTRACTION_ERROR_FIELD, toFailedDocument } from "../../../../../lib/extractionErrors";

export const runtime = "nodejs";
// Allow up to 60s so extraction (parallelized) can finish; Vercel Pro supports 60s.
export const maxDuration = 60;

/** A run older than this was killed by the platform, so let the user retry it. */
const STALE_PROCESSING_MS = 2 * 60 * 1000;

/** Build the response from what is saved: 200 when comparable, 422 for bad files, 503 for our faults. */
async function outcomeResponse(sessionId: string) {
  const docs = await prisma.document.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
    include: { extracted: { where: { name: EXTRACTION_ERROR_FIELD } } }
  });
  const failedDocuments = docs.filter((d) => d.status === "FAILED").map(toFailedDocument);
  if (docs.length - failedDocuments.length >= 2) {
    return NextResponse.json({ status: "COMPLETED", failedDocuments });
  }
  return NextResponse.json(
    { status: "FAILED", error: batchFailureMessage(docs.length, failedDocuments), failedDocuments },
    { status: failedDocuments.some((d) => d.temporary) ? 503 : 422 }
  );
}

export async function POST(
  request: NextRequest,
  { params }: { params: { sessionId: string } }
) {
  const rateLimitRes = await checkRateLimit(request, "process");
  if (rateLimitRes) return rateLimitRes;
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const session = await prisma.comparisonSession.findFirst({
    where: { id: params.sessionId, userId: user.id },
    include: { documents: true }
  });
  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }
  if (session.documents.length < 2) {
    return NextResponse.json(
      { error: "Upload at least two documents." },
      { status: 400 }
    );
  }

  if (
    session.status === "PROCESSING" &&
    Date.now() - session.updatedAt.getTime() < STALE_PROCESSING_MS
  ) {
    return NextResponse.json({ status: session.status }, { status: 202 });
  }

  if (session.status === "COMPLETED") {
    return await outcomeResponse(session.id);
  }

  try {
    await processSessionExtraction(session.id);
    return await outcomeResponse(session.id);
  } catch (err) {
    console.error("[process] session extraction failed", {
      sessionId: session.id,
      step: "SESSION",
      errorType: err instanceof Error ? err.name : "unknown"
    });
    await prisma.comparisonSession
      .update({
        where: { id: session.id },
        data: { status: "FAILED" }
      })
      .catch(() => undefined);
    return NextResponse.json(
      { status: "FAILED", error: "Something went wrong on our side while reading the resumes. Please try again." },
      { status: 500 }
    );
  }
}
