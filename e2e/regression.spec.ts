import { test, expect } from "@playwright/test";
import {
  attachConsoleErrorFail,
  logout,
  makePdfFixture,
  registerAndGoToUpload
} from "./utils";

test("regression: logout clears user-local state (context textarea)", async ({ page }) => {
  // Why: previously localStorage persisted across logout/login, leaking user context.
  const assertNoConsoleErrors = attachConsoleErrorFail(page);

  await registerAndGoToUpload(page);
  const context = page.getByPlaceholder(/paste the job description/i);
  await context.fill("E2E context should not persist after logout");
  await expect(context).toHaveValue(/E2E context/);

  await logout(page);

  // Sign in again (new user) and verify storage cleared (textarea starts empty).
  // We create a fresh account to keep tests isolated from DB cleanup needs.
  await registerAndGoToUpload(page);
  await expect(page.getByPlaceholder(/paste the job description/i)).toHaveValue("");

  await assertNoConsoleErrors();
});

test("golden path: upload 2 docs → generate insights → view compare dashboard → refresh", async ({ page }) => {
  // Why: core MVP value; must not regress.
  const assertNoConsoleErrors = attachConsoleErrorFail(page);

  await registerAndGoToUpload(page);

  const a = await makePdfFixture(
    "Resume: Alice Example. 10 years PM. Metrics: +25% conversion.",
    "alice.pdf"
  );
  const b = await makePdfFixture(
    "Resume: Bob Example. 7 years PM. Vague impact; no metrics.",
    "bob.pdf"
  );

  // Hidden file input still exists; Playwright can set files even if hidden.
  await page.locator('input[type="file"]').setInputFiles([a, b]);

  await page.getByRole("button", { name: /^rank these/i }).click();

  await expect(page).toHaveURL(/\/compare\//, { timeout: 120_000 });
  await expect(page.getByText(/2 resumes ranked/i)).toBeVisible({
    timeout: 120_000
  });

  // Keyword scores are only a fallback. Seeing them here means AI scoring is broken or out of credit.
  await expect(page.getByText(/AI scoring is unavailable/i)).toHaveCount(0);

  await page.reload();
  await expect(page.getByText(/2 resumes ranked/i)).toBeVisible();

  await assertNoConsoleErrors();
});

test("regression: resetting the session in one tab clears it in the others", async ({ browser }) => {
  // Why: ensures no stale protected UI survives across tabs after logout.
  const context = await browser.newContext();
  const page1 = await context.newPage();
  const page2 = await context.newPage();
  const assert1 = attachConsoleErrorFail(page1);
  const assert2 = attachConsoleErrorFail(page2);

  await registerAndGoToUpload(page1);
  await page1.request.post("/api/auth/guest");
  await page1.getByPlaceholder(/paste the job description/i).fill("Only for this session");
  await page2.goto("/upload");
  await expect(page2.getByRole("heading", { name: "Rank resumes", exact: true })).toBeVisible();

  await logout(page1);

  await page2.reload();
  await page2.waitForLoadState("domcontentloaded");

  const cookiesAfter = await context.cookies();
  const storage = await context.storageState();
  const hasSessionCookie =
    cookiesAfter.some((c) => c.name === "specsheet_session") ||
    storage.cookies.some((c) => c.name === "specsheet_session");

  const debug = `url=${page2.url()}\n` +
    `hasSessionCookie=${hasSessionCookie}\n` +
    `cookies=${cookiesAfter.map((c) => `${c.name} (${c.domain}${c.path})`).join(", ")}`;

  expect(hasSessionCookie, debug).toBe(false);
  if (page2.url().includes("/login")) {
    // Login required: the middleware must send the other tab to the sign-in page.
    await expect(page2.getByRole("button", { name: /^sign in$/i }), debug).toBeVisible();
  } else {
    // Guest mode: the other tab gets an empty upload page and no access to earlier data.
    await expect(page2.getByPlaceholder(/paste the job description/i), debug).toHaveValue("");
    expect((await page2.request.post("/api/sessions")).status(), debug).toBe(401);
  }

  await assert1();
  await assert2();
});

test("invalid input: selecting 1 file shows actionable error", async ({ page }) => {
  // Why: common user mistake; must provide clear guidance.
  const assertNoConsoleErrors = attachConsoleErrorFail(page);
  await registerAndGoToUpload(page);

  const one = await makePdfFixture("Only one doc", "one.pdf");
  await page.locator('input[type="file"]').setInputFiles([one]);

  await expect(page.getByText(/add at least one more/i)).toBeVisible();

  await assertNoConsoleErrors();
});

