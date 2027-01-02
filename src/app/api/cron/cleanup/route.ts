import { NextRequest, NextResponse } from "next/server";
import { deleteOldCounts } from "../../../../lib/rate-limit";
import { deleteExpiredBatches } from "../../../../services/deletionService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Deletes expired batches. Vercel calls this once a day (see vercel.json).
 * Without CRON_SECRET it still runs, because skipping deletion would break our privacy promise, and
 * calling it early can only delete what is already due.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const result = await deleteExpiredBatches(45_000);
  await deleteOldCounts();
  console.log("[cleanup]", result);
  return NextResponse.json({ ok: result.failed === 0 && result.finished }, { status: result.failed ? 500 : 200 });
}
