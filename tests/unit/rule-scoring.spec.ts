import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { rankDocuments } from "../../src/lib/multiDocRanking";
import { isInResume } from "../../src/lib/quoteCheck";
import { matchJob, parseJob, parseResume, scoreResume } from "../../src/lib/ruleScoring";

/**
 * Fictional jobs and resumes written by an AI, with the scores HireSignal's own AI gave them (Claude Haiku 4.5,
 * December 2026). The rules were tuned on the "dev" jobs only; the "holdout" jobs check they work on others.
 */
type Entry = { profile: string; ai: { fit: number; total: number }; text: string };
type JobSet = { split: "dev" | "holdout"; title: string; jd: string; resumes: Entry[] };
const sets: JobSet[] = JSON.parse(readFileSync("tests/fixtures/ranking-benchmark.json", "utf8"));

function compare(list: JobSet[], change = (text: string) => text) {
  let pairs = 0, agree = 0, topFound = 0, stufferInTop = 0;
  for (const set of list) {
    const docs = set.resumes.map((r, i) => ({ id: String(i), filename: `candidate-${i + 1}.pdf`, normalizedText: change(r.text), attributes: [] }));
    const order = rankDocuments({ lens: "HIRING", docs, contextText: set.jd }).ranked.map((r) => Number(r.id));
    const place = (i: number) => order.indexOf(i);
    set.resumes.forEach((a, i) => set.resumes.forEach((b, j) => {
      if (a.ai.fit - b.ai.fit < 10) return;
      pairs++;
      if (place(i) < place(j)) agree++;
    }));
    const aiTop = set.resumes.map((r, i) => ({ i, ...r.ai })).sort((a, b) => b.fit - a.fit || b.total - a.total).slice(0, 3);
    topFound += aiTop.filter(({ i }) => place(i) < 3).length;
    if (place(set.resumes.findIndex((r) => r.profile === "stuffer")) < 3) stufferInTop++;
  }
  return { agreement: agree / pairs, topShare: topFound / (list.length * 3), stufferInTop };
}

for (const split of ["dev", "holdout"] as const) {
  test(`orders candidates much as the AI does (${split} jobs)`, () => {
    const result = compare(sets.filter((s) => s.split === split));
    console.log(split, result);
    expect(result.agreement).toBeGreaterThanOrEqual(0.9);
    expect(result.topShare).toBeGreaterThanOrEqual(0.9);
    expect(result.stufferInTop).toBe(0);
  });
}

test("still works when the file loses its bullet marks and blank lines", () => {
  const result = compare(sets, (t) => t.split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "")).filter(Boolean).join("\n"));
  console.log("no bullets", result);
  expect(result.agreement).toBeGreaterThanOrEqual(0.88);
  expect(result.stufferInTop).toBe(0);
});

test("a skill is never found inside another word", () => {
  const job = parseJob("Office Assistant\nRequirements:\n- Maintain email records and go to weekly meetings");
  const names = job.requirements.flatMap((r) => r.skills.map((s) => s.skill.name));
  expect(names).not.toContain("artificial intelligence");
  expect(names).not.toContain("go");
});

test("a skill proved at work is worth more than one only listed", () => {
  const job = parseJob("Python Developer\nRequirements:\n- 3+ years building services in Python\n- PostgreSQL");
  const resume = (bullet: string, skills: string) =>
    parseResume(`Experience\nDeveloper, Example Ltd, Jan 2020 - Dec 2025\n- ${bullet}\nSkills\n${skills}`, new Date(2026, 11, 31));
  const proved = matchJob(job, resume("Built 12 Python services on PostgreSQL", "Git"));
  const listed = matchJob(job, resume("Answered 12 phone calls a day at reception", "Python, PostgreSQL"));
  expect(proved.fit).toBeGreaterThan(listed.fit + 20);
});

test("reads common date formats and does not count overlapping jobs twice", () => {
  const { jobs } = parseResume(
    "Experience\nAnalyst, A Ltd\n03/2020 - 02/2022\n- One\nAnalyst, B Ltd | Mar 2021 – Present\n- Two\nAnalyst, C Ltd, 2015 to 2017\n- Three",
    new Date(2026, 11, 31)
  );
  expect(jobs.map((j) => j.end - j.start)).toEqual([24, 70, 36]);
});

test("quotes shown as evidence are word for word, and no job description means no fit score", () => {
  const text = sets[0].resumes[0].text;
  const scored = scoreResume(text, null);
  expect(scored.fit).toBe(0);
  const evidence = scored.dimensions.find((d) => d.dimension === "Evidence & Metrics")!;
  expect(isInResume(evidence.evidenceSnippet, text)).toBe(true);
});

test("survives empty and odd input, and ranks 500 resumes quickly", () => {
  for (const text of ["", "   ", "\u0000\n---\n", "x".repeat(40000), "2020 - 2010\n(((", "Skills:\nExperience:"]) {
    expect(scoreResume(text, parseJob("Senior Nurse needed")).total).toBeGreaterThanOrEqual(6);
  }
  const docs = Array.from({ length: 500 }, (_, i) => ({ id: String(i), filename: `${i}.pdf`, attributes: [], normalizedText: sets[i % 10].resumes[i % 8].text }));
  const start = Date.now();
  expect(rankDocuments({ lens: "HIRING", docs, contextText: sets[0].jd }).ranked).toHaveLength(500);
  const ms = Date.now() - start;
  console.log("500 resumes in", ms, "ms");
  expect(ms).toBeLessThan(10_000);
});
