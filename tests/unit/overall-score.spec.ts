import { test, expect } from "@playwright/test";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import type { RankedDocument } from "../../src/lib/multiDocRanking";
import { finishRanking, jobParts, mustsNobodyShows, requirementSummary, resultLabel, tidyChecklist, type RequirementStatus } from "../../src/lib/overallScore";
import { toCsv, toPdf, toXlsx } from "../../src/lib/exportResults";

const NAMES = ["Role Fit", "Scope & Seniority", "Evidence & Metrics", "Ownership & Leadership", "Clarity & Structure", "Risk Signals"];
const checks = (statuses: RequirementStatus[]) =>
  statuses.map((status, i) => ({ text: `Requirement ${i + 1}`, must: i < 4, status, evidence: status === "missing" ? "" : "Led delivery of a platform", note: "Why" }));
const doc = (id: string, total: number, statuses?: RequirementStatus[]): RankedDocument => ({
  id, filename: `${id}.pdf`, rank: 0, total, clarity: 3, riskHygiene: 3, contextFitPercent: 0,
  requirements: statuses && checks(statuses), matchedKeywords: [], missingKeywords: [],
  dimensions: NAMES.map((dimension) => ({ dimension, score: 3, evidenceSnippet: "Led delivery", scoreReason: "Reason" })),
  risks: [], interviewKit: { verifyQuestions: [], proofRequests: [] }, scoringEngine: "claude"
});

const points = (statuses: RequirementStatus[], musts: number) => {
  const parts = jobParts(statuses.map((status, i) => ({ text: `R${i}`, must: i < musts, status, evidence: "", note: "" })));
  return parts.map((p) => `${p.name} ${p.points}/${p.of}`).join(", ");
};

test("must-haves carry at least 50 of the 70 job points, and partly met earns half", () => {
  expect(points(["met", "partly", "missing", "missing", "met"], 4)).toBe("Must-haves 23/62, Nice-to-haves 8/8");
  expect(points(["met", "partly"], 2)).toBe("Must-haves 53/70");
  expect(points(["met", "partly"], 0)).toBe("Nice-to-haves 53/70");
  // One must-have is never worth less than two nice-to-haves, however the list is split.
  for (let musts = 1; musts < 20; musts++) {
    for (let nices = 1; musts + nices <= 20; nices++) {
      const [m, n] = jobParts(Array.from({ length: musts + nices }, (_, i) => ({ text: "", must: i < musts, status: "met", evidence: "", note: "" })));
      expect(m.of + n.of).toBe(70);
      expect(m.of / musts).toBeGreaterThanOrEqual((2 * n.of) / nices - 1);
    }
  }
});

test("making a requirement nobody shows the only must-have changes every score", () => {
  // The reported case: procurement is on none of the five resumes. These are the AI's real results for them.
  const batch = (onlyProcurement: boolean) => {
    const row = (id: string, total: number, statuses: RequirementStatus[]) => ({
      ...doc(id, total),
      requirements: ["Digital", "Deadlines", "Delivery", "Vision", "Procurement"].map((text, i) => ({ text, must: onlyProcurement ? i === 4 : i !== 2 && i !== 3, status: statuses[i], evidence: "", note: "" }))
    });
    return finishRanking([
      row("nikhil", 17, ["partly", "partly", "met", "met", "missing"]),
      row("avnish", 22, ["met", "met", "met", "partly", "missing"]),
      row("niranjan", 19, ["partly", "partly", "met", "partly", "missing"]),
      row("sharan", 18, ["partly", "partly", "met", "met", "missing"]),
      row("ramesh", 17, ["partly", "partly", "met", "partly", "missing"])
    ], true);
  };
  const first = batch(false).ranked;
  const { ranked, recommendation } = batch(true);
  for (const c of ranked) {
    expect(c.overall).toBeLessThan(first.find((f) => f.id === c.id)!.overall!);
    expect(resultLabel(c).tone).not.toBe("ok");
  }
  expect(recommendation).toMatchObject({ strength: "none", headline: "None of these resumes shows a must-have" });
  expect(mustsNobodyShows(ranked)).toEqual(["Procurement"]);
});

test("the two parts always add up to the score, and order and rank follow it", () => {
  // The reported case: the same match on the job, with 18, 16 and 14 points for resume strength.
  const same: RequirementStatus[] = ["met", "partly", "missing", "missing", "missing"];
  const { ranked } = finishRanking([doc("c", 14, same), doc("a", 18, same), doc("b", 16, same), doc("d", 16, same)], true);
  expect(ranked.map((r) => [r.id, r.rank])).toEqual([["a", 1], ["b", 2], ["d", 2], ["c", 4]]);
  for (const r of ranked) expect(r.jobPoints! + r.total).toBe(r.overall);
  expect(new Set(ranked.map((r) => r.overall)).size).toBe(3);
});

test("a better match on the job beats a stronger resume for other work", () => {
  const { ranked, recommendation } = finishRanking(
    [doc("polished", 28, ["missing", "missing", "missing", "missing", "missing"]), doc("fits", 17, ["met", "met", "met", "partly", "missing"])],
    true
  );
  expect(ranked[0].id).toBe("fits");
  expect(ranked[1].overall).toBe(28);
  expect(resultLabel(ranked[1]).label).toBe("Weak match");
  expect(recommendation.strength).toBe("strong");
});

test("without a job description only resume strength is used", () => {
  const { ranked } = finishRanking([doc("a", 14), doc("b", 20)], false);
  expect(ranked.map((r) => [r.id, r.overall, r.jobPoints])).toEqual([["b", undefined, undefined], ["a", undefined, undefined]]);
});

test("nobody is recommended when every score is low", () => {
  const none: RequirementStatus[] = ["missing", "missing", "missing", "missing", "missing"];
  expect(finishRanking([doc("a", 20, none), doc("b", 12, none)], true).recommendation.strength).toBe("none");
});

test("the summary counts match the list", () => {
  expect(requirementSummary(checks(["met", "met", "partly", "missing", "missing"]))).toBe("2 of 5 requirements met, 1 partly");
});

const exportOf = (names: string[]) => {
  const { ranked } = finishRanking(names.map((n, i) => doc(n, 20 - (i % 10), ["met", "partly", "missing", "missing", "met"])), true);
  return { job: "Delivery lead", date: "2026-12-31", ranked, aiPowered: true, unscored: ["scan.pdf"], nameOf: (f: string) => f.replace(".pdf", "") };
};

test("CSV keeps accents and commas, and never runs resume text as a formula", () => {
  const csv = toCsv(exportOf(["José, Núñez", '=HYPERLINK("http://bad")']));
  expect(csv.startsWith("\ufeffRank,Candidate,Score (out of 100)")).toBe(true);
  expect(csv).toContain('"José, Núñez"');
  expect(csv).toContain(`"'=HYPERLINK(""http://bad"")"`);
  expect(csv).not.toMatch(/(^|,)"?=/m);
});

test("Excel has every candidate, with scores as numbers", async () => {
  const zip = await JSZip.loadAsync(await toXlsx(exportOf(["José & <Co>", "Bo"])));
  const sheet = await zip.file("xl/worksheets/sheet1.xml")!.async("string");
  expect(sheet).toContain("José &amp; &lt;Co&gt;");
  expect(sheet).toMatch(/<c r="C2" s="5"><v>\d+<\/v><\/c>/);
  expect((await zip.file("xl/worksheets/sheet2.xml")!.async("string")).match(/<row /g)).toHaveLength(1 + 2 * (5 + 6));
});

test("PDF is made for 500 people and for names it has no letters for", async () => {
  const pdf = await PDFDocument.load(await toPdf(exportOf(["प्रिया", "Łukasz Żak", ...Array.from({ length: 498 }, (_, i) => `Person ${i}`)])));
  expect(pdf.getPageCount()).toBeGreaterThan(30);
  expect(pdf.getPageCount()).toBeLessThan(90);
});

test("blank and repeated requirements are dropped", () => {
  const item = (text: string, must = true) => ({ text, must });
  expect(tidyChecklist([item(" SQL  skills "), item(""), item("sql skills", false), item("Python", false)])).toEqual([item("SQL skills"), item("Python", false)]);
});

test("score labels change exactly where the explanation on the results page says they do", () => {
  const label = (overall: number) => resultLabel({ total: 0, overall }).label;
  expect([100, 75, 74, 60, 59, 40, 39, 0].map(label)).toEqual(["Strong match", "Strong match", "Good match", "Good match", "Partial match", "Partial match", "Weak match", "Weak match"]);
  expect([30, 27, 26, 23, 22, 18, 17, 13, 12, 0].map((total) => resultLabel({ total }).label)).toEqual(["Strong", "Strong", "Good", "Good", "Fair", "Fair", "Weak", "Weak", "Very weak", "Very weak"]);
});
