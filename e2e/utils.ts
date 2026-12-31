import { expect, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

export function attachConsoleErrorFail(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const source = `${msg.location().url} ${msg.text()}`;
    // Vercel serves its analytics script only on Vercel, so it is missing on a local build.
    if (source.includes("/_vercel/")) return;
    // A first-time visitor is refused once, then given a guest session.
    if (/\/api\/sessions\b/.test(source) && source.includes("401")) return;
    // Signing out clears site data, which can cut off a link Next.js was preloading. It then loads normally.
    if (msg.text().startsWith("Failed to fetch RSC payload")) return;
    errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));

  return async () => {
    expect(errors, `Console/page errors detected:\n${errors.join("\n")}`).toEqual([]);
  };
}

export async function registerAndGoToUpload(page: Page) {
  // Sign-ups are limited per network address. Each test acts as its own visitor, so the suite can't block itself.
  const part = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
  // Most deployments run in guest mode; /upload should be accessible.
  // If the app redirects to /login (auth-required mode), fall back to UI registration.
  await page.goto("/upload");
  await page.waitForLoadState("domcontentloaded");

  if (page.url().includes("/login")) {
    const email = `e2e+${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
    const password = "TestPass!234";

    await page.getByRole("button", { name: /create an account/i }).click();
    await page.getByPlaceholder("you@company.com").fill(email);
    await page.getByPlaceholder("••••••••").fill(password);
    await page.getByRole("button", { name: /create your account/i }).click();
    await expect(page).toHaveURL(/\/upload$/);
  }

  await expect(page.getByRole("heading", { name: "Rank resumes", exact: true })).toBeVisible();
}

export async function logout(page: Page) {
  // In guest-only mode there may be no visible "Sign out" UI.
  const signOutButton = page.getByRole("button", { name: /sign out/i });
  if (await signOutButton.count()) {
    await signOutButton.first().click();
  } else {
    // Clear-Site-Data only applies on navigations, so use a real navigation to the logout route.
    await page.goto("/api/auth/logout");
  }

  await expect(page).toHaveURL(/\/(login|upload)$/);
}

export async function makePdfFixture(text: string, filename: string) {
  const dir = path.join(os.tmpdir(), "decision-compare-e2e");
  await mkdir(dir, { recursive: true });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText(text, { x: 48, y: 740, size: 14, font, color: rgb(0, 0, 0) });

  const bytes = await pdf.save();
  const filePath = path.join(dir, filename);
  await writeFile(filePath, bytes);
  return filePath;
}

