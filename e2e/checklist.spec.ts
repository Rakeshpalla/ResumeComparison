import { test, expect } from "@playwright/test";
import { attachConsoleErrorFail, makePdfFixture, registerAndGoToUpload } from "./utils";

test("the recruiter approves the checklist before scoring, and can change it afterwards", async ({ page }) => {
  // Why: scores are only defensible if the recruiter agreed what was checked, and everyone got the same list.
  const assertNoConsoleErrors = attachConsoleErrorFail(page);
  const scoring: number[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/score") && r.postData()?.includes("documentIds")) scoring.push(Date.now());
  });

  await registerAndGoToUpload(page);
  await page.getByPlaceholder(/paste the job description/i).fill("Buyer. Must have: procurement experience, digital experience. Nice to have: budget ownership.");
  const files = await Promise.all(
    ["amy", "ben"].map((n) => makePdfFixture(`Resume: ${n} Example. Six years in procurement. Cut costs by 12% in 2024.`, `${n}.pdf`))
  );
  await page.locator('input[type="file"]').setInputFiles(files);
  await page.getByRole("button", { name: /^rank these/i }).click();

  // Nothing is scored until the list is approved.
  await expect(page.getByRole("heading", { name: "Check the list before we score" })).toBeVisible({ timeout: 60_000 });
  const items = page.getByRole("textbox", { name: /^Requirement \d+$/ });
  const suggested = await items.count();
  expect(suggested).toBeGreaterThan(0);
  expect(scoring).toHaveLength(0);

  await page.getByRole("button", { name: "Add a requirement" }).click();
  await page.keyboard.type("Contract negotiation");
  await page.getByRole("button", { name: "Score 2 resumes" }).click();
  await expect(page.getByText(/2 resumes ranked/i)).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#candidate-detail").getByText("Contract negotiation", { exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp(`of ${suggested + 1} requirements met`)).first()).toBeVisible();
  const afterFirst = scoring.length;

  // Must-have or nice-to-have only changes the sums.
  await page.getByRole("button", { name: "Edit checklist" }).click();
  await expect(page.getByRole("button", { name: "Rank again" })).toBeDisabled(); // nothing changed yet
  await page.getByRole("group", { name: `Importance of requirement ${suggested + 1}` }).getByRole("button", { name: "Nice to have" }).click();
  await expect(page.getByText("Scores will be worked out again.")).toBeVisible();
  await page.getByRole("button", { name: "Rank again" }).click();
  await expect(page.locator("#candidate-detail").getByText("Contract negotiation (nice to have)")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Ranked again with your changes.")).toBeVisible();
  expect(scoring).toHaveLength(afterFirst);

  // Removing one changes what is checked, so everyone is scored again.
  await page.getByRole("button", { name: "Edit checklist" }).click();
  await page.getByRole("button", { name: `Remove requirement ${suggested + 1}` }).click();
  await expect(page.getByText("The AI will read all 2 resumes again.")).toBeVisible();
  await page.getByRole("button", { name: "Rank again" }).click();
  await expect(page.getByText(new RegExp(`of ${suggested} requirements met`)).first()).toBeVisible({ timeout: 60_000 });
  expect(scoring.length).toBeGreaterThan(afterFirst);

  // An approved list is remembered.
  await page.reload();
  await expect(page.getByText(/2 resumes ranked/i)).toBeVisible({ timeout: 30_000 });

  // The next batch starts with an empty job description, and these results keep theirs.
  const results = page.url();
  await page.getByRole("link", { name: "New batch" }).click();
  await expect(page.getByPlaceholder(/paste the job description/i)).toHaveValue("");
  await page.goto(results);
  await expect(page.getByText("Buyer. Must have")).toBeVisible({ timeout: 30_000 });
  await assertNoConsoleErrors();
});
