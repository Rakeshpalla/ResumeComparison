import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Readiness probe for uptime monitors: 200 when the app can work, 503 when it can't.
 * Only the database is needed, because uploaded files are not stored.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    // The message can name the database server, so it goes to the log and not to visitors.
    console.error("[health] database unavailable", err);
    return NextResponse.json({ ok: false, error: "Database unavailable." }, { status: 503 });
  }
}
