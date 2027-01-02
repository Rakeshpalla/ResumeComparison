import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/db";
import { checkRateLimit } from "../../../../../lib/rate-limit";
import { sanitizePlainText } from "../../../../../lib/sanitize";
import { MAX_REQUIREMENTS, MAX_REQUIREMENT_CHARS } from "../../../../../lib/limits";
import { tidyChecklist } from "../../../../../lib/overallScore";
import { isClaudeEnabled } from "../../../../../lib/ai/claudeClient";
import { jobKeyFor } from "../../../../../lib/ai/aiRanking";
import { confirmChecklist, getChecklist } from "../../../../../services/scoreCache";

export const runtime = "nodejs";
// Reading a job description can take up to ~30s with retries.
export const maxDuration = 60;

const bodySchema = z.object({
  contextText: z.string().catch(""),
  /** The recruiter's own version. Leave out to read the current list. */
  requirements: z
    .array(z.object({ text: z.string().max(MAX_REQUIREMENT_CHARS), must: z.boolean() }))
    .max(MAX_REQUIREMENTS)
    .optional()
});

/** Read a batch's checklist for a job, or save the version the recruiter approved. */
export async function POST(request: NextRequest, { params }: { params: { sessionId: string } }) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: `Use up to ${MAX_REQUIREMENTS} requirements of up to ${MAX_REQUIREMENT_CHARS} characters each.` }, { status: 400 });
  }
  const rateLimitRes = await checkRateLimit(request, "score");
  if (rateLimitRes) return rateLimitRes;
  const user = await getUserFromRequest(request);
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const session = await prisma.comparisonSession.findFirst({ where: { id: params.sessionId, userId: user.id }, select: { id: true } });
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });

  const contextText = sanitizePlainText(parsed.data.contextText, 50000);
  // The rules make their own list, so without AI there is nothing to review.
  if (!contextText || !isClaudeEnabled()) return NextResponse.json({ requirements: null, confirmed: false });
  const jobKey = jobKeyFor(contextText);

  if (parsed.data.requirements) {
    const requirements = tidyChecklist(parsed.data.requirements.map((r) => ({ ...r, text: sanitizePlainText(r.text, MAX_REQUIREMENT_CHARS) })));
    await confirmChecklist(session.id, jobKey, requirements);
    return NextResponse.json({ requirements, confirmed: true });
  }
  const checklist = await getChecklist(session.id, jobKey, contextText);
  return NextResponse.json({ requirements: checklist?.requirements ?? null, confirmed: checklist?.confirmed ?? false });
}
