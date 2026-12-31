import { test, expect } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { registerAndGoToUpload } from "./utils";

const mimeType = "application/pdf";

/** Small PDFs on purpose: files of about 1 KB used to fail in production. */
async function resume(name: string) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  [
    `${name}, Product Manager`,
    "Northwind Pay (fictional), 2019-2025",
    "Led a team of 6 and raised conversion by 12% in 9 months",
    "Owned the payments roadmap and SQL reporting for 40 stakeholders"
  ].forEach((line, i) => page.drawText(line, { x: 40, y: 740 - i * 16, size: 10, font }));
  return { name: `${name}.pdf`, mimeType, buffer: Buffer.from(await pdf.save()) };
}
const corrupt = { name: "corrupt.pdf", mimeType, buffer: Buffer.from("%PDF-1.4\nbroken") };
const notAPdf = { name: "fake.pdf", mimeType, buffer: Buffer.from("hello world") };

test("bad files are named with a reason and the good resumes are still compared", async ({ page }) => {
  await registerAndGoToUpload(page);
  await page.getByPlaceholder(/paste the job description/i).fill("Product manager for payments. SQL and roadmap ownership.");
  await page
    .locator('input[type="file"]')
    .setInputFiles([await resume("Alex"), corrupt, await resume("Blair"), notAPdf, await resume("Casey")]);
  await page.getByRole("button", { name: /^rank these/i }).click();

  await expect(page).toHaveURL(/\/compare\//, { timeout: 60_000 });
  const notice = page.getByRole("alert").filter({ hasText: "not included in these results" });
  await expect(notice).toContainText("2 files", { timeout: 60_000 });
  await expect(notice).toContainText("corrupt.pdf: The file is damaged");
  await expect(notice).toContainText("fake.pdf: Unsupported file format");
  await page.getByRole("button", { name: "Score 3 resumes" }).click({ timeout: 60_000 });
  await expect(page.getByText("3 resumes ranked")).toBeVisible({ timeout: 70_000 });
});

test("one usable resume gives a specific error and no scores", async ({ page }) => {
  await registerAndGoToUpload(page);
  await page.locator('input[type="file"]').setInputFiles([await resume("Alex"), corrupt]);
  const response = page.waitForResponse((r) => r.url().endsWith("/process"));
  await page.getByRole("button", { name: /^rank these/i }).click();

  expect((await response).status()).toBe(422);
  await expect(page.getByText(/only 1 of 2 could be read.*corrupt\.pdf: The file is damaged/)).toBeVisible();
  await expect(page).toHaveURL(/\/upload/);
});
