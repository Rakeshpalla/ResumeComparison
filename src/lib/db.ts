import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const QUERY_TIMEOUT_MS = Number(process.env.DATABASE_CONNECTION_TIMEOUT) || 30_000;
const isTransientError = (e: unknown): boolean => {
  const msg = e instanceof Error ? e.message : String(e);
  return /connection|timeout|ECONNREFUSED|ETIMEDOUT|deadlock|serialization/i.test(msg);
};

/**
 * Every server instance keeps its own connections. Use Neon's pooler, which accepts thousands,
 * and let one instance serve several visitors at once (Prisma's default is only 3 on Vercel).
 */
export function pooledDatabaseUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    const isNeon = url.hostname.endsWith(".neon.tech");
    if (isNeon && !url.hostname.split(".")[0].endsWith("-pooler")) {
      url.hostname = url.hostname.replace(/^[^.]+/, "$&-pooler");
    }
    if (!url.searchParams.has("connection_limit")) url.searchParams.set("connection_limit", "10");
    if (!url.searchParams.has("pool_timeout")) url.searchParams.set("pool_timeout", "20");
    return url.href;
  } catch {
    return raw;
  }
}

const databaseUrl = pooledDatabaseUrl(process.env.DATABASE_URL);

const prismaClient = new PrismaClient({
  ...(databaseUrl ? { datasourceUrl: databaseUrl } : {}),
  log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"]
});

prismaClient.$use(async (params, next) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Query timeout")), QUERY_TIMEOUT_MS);
  });
  try {
    return await Promise.race([next(params), timeoutPromise]);
  } catch (e) {
    if (isTransientError(e)) {
      try {
        return await next(params);
      } catch {
        throw e;
      }
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
});

export const prisma = globalForPrisma.prisma ?? prismaClient;
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
