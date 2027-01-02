import { prisma } from "../lib/db";
import { RETENTION_DAYS } from "../lib/limits";
import { deleteObjects } from "./storage";

/** Files are no longer stored, but batches from before December 31, 2026 can still have some. */
const isStoredFile = (key: string) => !key.startsWith("not-stored/");

/** Delete a batch for good: stored files first, so a failure never leaves a file nothing points to. */
export async function deleteBatch(sessionId: string) {
  const documents = await prisma.document.findMany({ where: { sessionId }, select: { s3Key: true } });
  await deleteObjects(documents.map((d) => d.s3Key).filter(isStoredFile));
  await prisma.$transaction([
    prisma.extractedField.deleteMany({ where: { document: { sessionId } } }),
    prisma.normalizedAttribute.deleteMany({ where: { sessionId } }),
    prisma.document.deleteMany({ where: { sessionId } }),
    prisma.comparisonSession.deleteMany({ where: { id: sessionId } })
  ]);
}

/** Delete every batch older than the retention period, oldest first, until done or out of time. */
export async function deleteExpiredBatches(timeLimitMs: number) {
  const stopAt = Date.now() + timeLimitMs;
  const createdAt = { lt: new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000) };
  const failed: string[] = [];
  let deleted = 0;
  while (Date.now() < stopAt) {
    const batches = await prisma.comparisonSession.findMany({
      where: { createdAt, id: { notIn: failed } },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: { id: true }
    });
    if (batches.length === 0) return { deleted, failed: failed.length, finished: true };
    for (const { id } of batches) {
      if (Date.now() >= stopAt) break;
      try {
        await deleteBatch(id);
        deleted++;
      } catch (err) {
        // One bad batch must not stop the others. It is tried again on the next run.
        failed.push(id);
        console.error("[cleanup] batch not deleted", { sessionId: id, errorType: err instanceof Error ? err.name : "unknown" });
      }
    }
  }
  return { deleted, failed: failed.length, finished: false };
}
