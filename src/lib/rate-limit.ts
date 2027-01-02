/**
 * Usage limits for API routes. Counts are kept in the database, because on Vercel each server has its
 * own memory and a limit kept there could be passed by reaching another server.
 * Disabled when RATE_LIMIT_ENABLED=false, and by default in development.
 */

import { createHmac } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./db";
import { MAX_FILE_MB, MAX_RESUMES } from "./limits";

export type RateLimitBucket = "auth" | "guest" | "upload" | "process" | "rank" | "score" | "api";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const BUCKET_CONFIG: Record<RateLimitBucket, { max: number; windowMs: number }> = {
  auth: { max: 5, windowMs: 15 * MINUTE },
  // Limits are per IP address, so a whole office on one network shares them.
  guest: { max: 60, windowMs: 15 * MINUTE },
  // One request per file, so this allows about three full batches an hour.
  upload: { max: 3 * MAX_RESUMES, windowMs: HOUR },
  process: { max: 60, windowMs: HOUR },
  rank: { max: 200, windowMs: HOUR },
  // Each request scores a small group. This caps what one network can spend on AI in an hour.
  score: { max: 400, windowMs: HOUR },
  api: { max: 200, windowMs: 15 * MINUTE }
};

/** One full batch of the largest files, per user and hour. */
const UPLOAD_KB_MAX = MAX_RESUMES * MAX_FILE_MB * 1024;
/** Resumes the whole site may score with AI in one day, about four full batches. */
const DEFAULT_DAILY_AI_RESUMES = 2000;

type Usage = { count: number; resetAt: Date };
/** Used only while the database can't be reached. */
const memory = new Map<string, Usage>();

function countInMemory(key: string, amount: number, windowMs: number): Usage {
  const now = Date.now();
  for (const [k, entry] of memory) if (entry.resetAt.getTime() <= now) memory.delete(k);
  const entry = memory.get(key) ?? { count: 0, resetAt: new Date(now + windowMs) };
  entry.count += amount;
  memory.set(key, entry);
  return entry;
}

/** Add to a count and return the new total. One statement, so simultaneous requests can't miss each other. */
async function countUse(key: string, amount: number, windowMs: number): Promise<Usage> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  try {
    const rows = await prisma.$queryRaw<Usage[]>`
      INSERT INTO "rate_limits" AS r ("key", "count", "reset_at") VALUES (${key}, ${amount}, ${resetAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN r."reset_at" <= ${now} THEN EXCLUDED."count" ELSE r."count" + EXCLUDED."count" END,
        "reset_at" = CASE WHEN r."reset_at" <= ${now} THEN EXCLUDED."reset_at" ELSE r."reset_at" END
      RETURNING "count", "reset_at" AS "resetAt"`;
    return rows[0];
  } catch (err) {
    console.error("[rate-limit] using memory instead of the database", { errorType: err instanceof Error ? err.name : "unknown" });
    return countInMemory(key, amount, windowMs);
  }
}

function getClientId(request: NextRequest): string | null {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip")?.trim();
  // No identifiable IP (e.g. local/direct requests): skip rate limiting.
  if (!ip) return null;
  // Saved scrambled, so the table holds no readable IP addresses.
  return createHmac("sha256", process.env.JWT_SECRET ?? "").update(ip).digest("hex").slice(0, 32);
}

function isRateLimitEnabled(): boolean {
  const v = process.env.RATE_LIMIT_ENABLED;
  if (v === "false" || v === "0") return false;
  return !(process.env.NODE_ENV === "development" && !v);
}

function tooMany(error: string, resetAt: Date) {
  const retryAfter = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
  return NextResponse.json({ error, retryAfter }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
}

/** Count this request. Returns a 429 response when over the limit, else null. */
export async function checkRateLimit(request: NextRequest, bucket: RateLimitBucket): Promise<NextResponse | null> {
  if (!isRateLimitEnabled()) return null;
  const id = getClientId(request);
  if (!id) return null;
  const { max, windowMs } = BUCKET_CONFIG[bucket];
  const { count, resetAt } = await countUse(`${bucket}:${id}`, 1, windowMs);
  return count > max ? tooMany("Too many requests. Please try again later.", resetAt) : null;
}

/** Count an accepted file against the user's hourly upload size. Returns a 429 response when over it, else null. */
export async function checkUploadSize(userId: string, bytes: number): Promise<NextResponse | null> {
  if (!isRateLimitEnabled()) return null;
  const { count, resetAt } = await countUse(`upload_kb:${userId}`, Math.ceil(bytes / 1024), HOUR);
  return count > UPLOAD_KB_MAX ? tooMany("You have reached the hourly upload limit. Try again later.", resetAt) : null;
}

/** Count resumes about to be scored against the whole site's daily limit, which caps the AI bill. */
export async function checkDailyAiLimit(resumes: number): Promise<NextResponse | null> {
  if (!isRateLimitEnabled()) return null;
  const set = Number(process.env.AI_DAILY_RESUME_LIMIT);
  const max = Number.isFinite(set) && set > 0 ? set : DEFAULT_DAILY_AI_RESUMES;
  const { count, resetAt } = await countUse("ai_resumes", resumes, DAY);
  if (count <= max) return null;
  console.error("[rate-limit] daily AI limit reached", { max });
  return tooMany("AI scoring has reached today's limit. Please try again tomorrow.", resetAt);
}

export const deleteOldCounts = () => prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
