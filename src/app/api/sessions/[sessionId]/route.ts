import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../lib/auth";
import { prisma } from "../../../../lib/db";
import { checkRateLimit } from "../../../../lib/rate-limit";
import { deleteBatch } from "../../../../services/deletionService";

export const runtime = "nodejs";

/** Delete a batch now: its resumes, checklist and scores. */
export async function DELETE(request: NextRequest, { params }: { params: { sessionId: string } }) {
  const rateLimitRes = await checkRateLimit(request, "api");
  if (rateLimitRes) return rateLimitRes;
  const user = await getUserFromRequest(request);
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const session = await prisma.comparisonSession.findFirst({ where: { id: params.sessionId, userId: user.id }, select: { id: true } });
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  try {
    await deleteBatch(session.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[delete] batch not deleted", { sessionId: session.id, errorType: err instanceof Error ? err.name : "unknown" });
    return NextResponse.json({ error: "We couldn't delete this batch. Please try again." }, { status: 500 });
  }
}
