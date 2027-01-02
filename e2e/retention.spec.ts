import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { RETENTION_DAYS } from "../src/lib/limits";
import { makePdfFixture, registerAndGoToUpload } from "./utils";

// Reads DATABASE_URL from .env, and refuses anything but a database on this computer.
const url = () => process.env.DATABASE_URL ?? "";
let prisma: PrismaClient;
test.beforeAll(() => {
  prisma = new PrismaClient();
  expect(["localhost", "127.0.0.1"]).toContain(new URL(url()).hostname);
});
test.afterAll(() => prisma.$disconnect());

async function makeBatch(ageDays: number) {
  const user = await prisma.user.create({ data: { email: `guest-${randomUUID()}@guest.local`, passwordHash: "none" } });
  const session = await prisma.comparisonSession.create({
    data: { userId: user.id, createdAt: new Date(Date.now() - ageDays * 24 * 60 * 60 * 1000) }
  });
  const document = await prisma.document.create({
    data: {
      userId: user.id, sessionId: session.id, s3Key: `not-stored/${session.id}/a.pdf`, filename: "a.pdf",
      mimeType: "application/pdf", sizeBytes: 1, expiresAt: new Date(),
      extracted: { create: { name: "__raw_text__", value: "text", source: "raw" } }
    }
  });
  await prisma.normalizedAttribute.create({ data: { sessionId: session.id, documentId: document.id, key: "k", displayName: "K", value: "v" } });
  return { sessionId: session.id, documentId: document.id };
}

async function rowsLeft({ sessionId, documentId }: { sessionId: string; documentId: string }) {
  return Promise.all([
    prisma.comparisonSession.count({ where: { id: sessionId } }),
    prisma.document.count({ where: { id: documentId } }),
    prisma.extractedField.count({ where: { documentId } }),
    prisma.normalizedAttribute.count({ where: { documentId } })
  ]);
}

test("the daily cleanup deletes expired batches and keeps newer ones", async ({ request }) => {
  const expired = await makeBatch(RETENTION_DAYS + 1);
  const recent = await makeBatch(RETENTION_DAYS - 1);
  const response = await request.get("/api/cron/cleanup");
  expect(response.status()).toBe(200);
  expect(await rowsLeft(expired)).toEqual([0, 0, 0, 0]);
  expect(await rowsLeft(recent)).toEqual([1, 1, 1, 1]);
});

test("a visitor can't delete someone else's batch", async ({ page }) => {
  const other = await makeBatch(0);
  await registerAndGoToUpload(page);
  const status = await page.evaluate(async (id) => (await fetch(`/api/sessions/${id}`, { method: "DELETE" })).status, other.sessionId);
  expect([401, 404]).toContain(status);
  expect(await rowsLeft(other)).toEqual([1, 1, 1, 1]);
});

test("limits are counted in the database, even when requests arrive together", async ({ request }) => {
  const headers = { "x-forwarded-for": `10.9.${Date.now() % 250}.${Math.floor(Math.random() * 250)}` };
  const replies = await Promise.all(
    Array.from({ length: 8 }, () => request.post("/api/auth/login", { headers, data: { email: "nobody@example.com", password: "WrongPass!1" } }))
  );
  expect(replies.filter((r) => r.status() === 429)).toHaveLength(3);
});

test("the delete button removes the batch from the results page", async ({ page }) => {
  await registerAndGoToUpload(page);
  const text = "Product Manager, Northwind (fictional), 2019-2025. Led a team of 6 and raised conversion by 12 percent";
  await page.locator('input[type="file"]').setInputFiles([await makePdfFixture(text, "one.pdf"), await makePdfFixture(`${text} twice`, "two.pdf")]);
  await page.getByRole("button", { name: /^rank these/i }).click();
  await expect(page).toHaveURL(/\/compare\//, { timeout: 60_000 });
  const sessionId = page.url().split("/compare/")[1];
  await page.getByRole("button", { name: "Delete this batch" }).click({ timeout: 70_000 });
  await page.getByRole("button", { name: "Yes, delete them" }).click();
  await expect(page).toHaveURL(/\/upload$/);
  expect(await prisma.comparisonSession.count({ where: { id: sessionId } })).toBe(0);
  expect(await prisma.document.count({ where: { sessionId } })).toBe(0);
});
