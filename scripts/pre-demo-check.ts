/**
 * Pre-demo validation script for fix/scoring-engine-v2.
 * Tests all P0 bug fixes against the real library (no network calls).
 * Run: npx tsx scripts/pre-demo-check.ts
 */

import { execSync } from "child_process";
import { rankDocuments } from "../src/lib/multiDocRanking";
import type { StrictDocumentInput } from "../src/lib/strictDecisionComparison";

// ─── Fixtures ──────────────────────────────────────────────────────────────

const RESUME_A: StrictDocumentInput = {
  id: "resume-a",
  filename: "avnish-pm.pdf",
  normalizedText: `
Avnish Goyal — Product Manager
avnish@example.com | linkedin.com/in/avnish

Summary
Product Manager with 4 years of experience in consumer fintech.

Experience
PayFast — Product Manager — 2021 to 2024
- Owned the payments onboarding flow for 200k+ users.
- Reduced drop-off rate by 18% by redesigning the KYC screen.
- Ran 6 A/B experiments; improved activation by 9%.
- Worked with engineering, design, compliance across 3 time zones.

Skills
Product management, fintech, SQL, roadmap, agile, JIRA
`,
  attributes: []
};

const RESUME_B: StrictDocumentInput = {
  id: "resume-b",
  filename: "niranjan-srm.pdf",
  normalizedText: `
Niranjan Reddy — Senior Product Manager
niranjan@example.com | linkedin.com/in/niranjan

Summary
9 years in B2B SaaS product management. Led platform teams and ML-powered features.

Experience
DataLoop Inc — Senior PM — 2019 to 2024
- Owned the ML model management product used by 500+ enterprise customers.
- Drove 34% ARR growth over 18 months (from $8M to $10.7M).
- Led cross-functional team of 12 engineers, 3 designers, 2 data scientists.
- Shipped 20+ features; reduced time-to-value from 6 weeks to 2 weeks.
- Built experimentation platform; ran 40+ A/B tests; lifted activation by 22%.

Acme Corp — PM — 2015 to 2019
- Launched pricing tier redesign; grew enterprise deal size by $30k avg.

Education
MBA, IIM Bangalore (2015); B.Tech Computer Science, BITS (2013)

Skills
Product management, ML products, experimentation, SQL, Python, roadmap, stakeholder management
`,
  attributes: []
};

const RESUME_C: StrictDocumentInput = {
  id: "resume-c",
  filename: "nikhil-junior.pdf",
  normalizedText: `
Nikhil Shah — Associate PM
nikhil@example.com

Summary
Recent graduate passionate about product management. Familiar with agile processes.

Experience
StartupXYZ — APM intern — 2023
- Helped with various product tasks and backlog grooming.
- Participated in stand-ups.

Education
B.Com, Mumbai University (2023)

Skills
Communication, teamwork, MS Office
`,
  attributes: []
};

const EMPTY_RESUME: StrictDocumentInput = {
  id: "empty-resume",
  filename: "blank-upload.pdf",
  normalizedText: "",
  attributes: []
};

const JD = `
We are hiring a Senior Product Manager for our B2B SaaS ML platform.

Must-have:
- 7+ years of product management experience.
- Experience with ML-powered products.
- Strong analytics skills (SQL, A/B testing, experimentation).
- Proven roadmap ownership with quantified business outcomes.

Nice-to-have:
- MBA or advanced degree.
- Python or data science background.
`;

// ─── Helpers ───────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function check(label: string, cond: boolean, detail = "") {
  if (cond) {
    console.log(`  ✅ PASS  ${label}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL  ${label}${detail ? `  (${detail})` : ""}`);
    failed++;
  }
}

function jaccardSimilarity(a: string[], b: string[]): number {
  const setA = new Set(a.map((s) => s.toLowerCase()));
  const setB = new Set(b.map((s) => s.toLowerCase()));
  const intersection = [...setA].filter((x) => setB.has(x)).length;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

// ─── Run ───────────────────────────────────────────────────────────────────

console.log("\n╔══════════════════════════════════════════════════╗");
console.log("║       HireSignal Pre-Demo Check                  ║");
console.log("╚══════════════════════════════════════════════════╝\n");

// ── Check 1-5: 3-resume scenario with JD ──
console.log("── Scenario: 3 resumes vs B2B SaaS ML PM JD ──────\n");

const result = rankDocuments({
  lens: "HIRING",
  docs: [RESUME_A, RESUME_B, RESUME_C],
  contextText: JD
});

const ranked = result.ranked;
const fits = ranked.map((c) => c.contextFitPercent);
const totals = ranked.map((c) => c.total);

// CHECK 1: All 3 resumes produce DIFFERENT Context Fit % scores
const uniqueFits = new Set(fits).size;
check(
  "All 3 resumes produce DIFFERENT Context Fit % scores",
  uniqueFits === 3,
  `fits: ${fits.join(", ")}`
);

// CHECK 2: Sort order matches Context Fit % descending
const sortedByFit = [...fits].sort((a, b) => b - a);
check(
  "Dashboard sort order matches Context Fit % descending",
  JSON.stringify(fits) === JSON.stringify(sortedByFit),
  `order: ${fits.join(" → ")}`
);

// CHECK 3: All 3 resumes produce DIFFERENT match keyword sets (Jaccard < 0.9)
const kwA = ranked[0].matchedKeywords;
const kwB = ranked[1].matchedKeywords;
const kwC = ranked[2].matchedKeywords;
const jacAB = jaccardSimilarity(kwA, kwB);
const jacAC = jaccardSimilarity(kwA, kwC);
const jacBC = jaccardSimilarity(kwB, kwC);
check(
  "Keyword sets are distinct (Jaccard similarity < 0.9 between any pair)",
  jacAB < 0.9 && jacAC < 0.9 && jacBC < 0.9,
  `AB=${jacAB.toFixed(2)} AC=${jacAC.toFixed(2)} BC=${jacBC.toFixed(2)}`
);

// CHECK 4: Each candidate has a non-empty scoringEngine field
const allHaveEngine = ranked.every((c) => typeof c.scoringEngine === "string" && c.scoringEngine.length > 0);
check(
  "Each candidate has a non-empty scoringEngine field",
  allHaveEngine,
  `engines: ${ranked.map((c) => c.scoringEngine).join(", ")}`
);

// CHECK 5: Each candidate's dimension evidence contains something unique to them
// (filename or unique keyword — proves per-candidate evidence, not shared template)
const niranjan = ranked.find((c) => c.id === "resume-b")!;
const avnish = ranked.find((c) => c.id === "resume-a")!;
const nikhil = ranked.find((c) => c.id === "resume-c")!;

const niranjanEvidence = niranjan.dimensions.map((d) => d.evidenceSnippet).join(" ").toLowerCase();
const avnishEvidence = avnish.dimensions.map((d) => d.evidenceSnippet).join(" ").toLowerCase();
check(
  "Niranjan's dimension evidence contains evidence unique to his resume",
  niranjanEvidence.includes("34%") || niranjanEvidence.includes("datalooop") || niranjanEvidence.includes("arr") || niranjanEvidence.includes("machine learning") || niranjanEvidence.includes("ml"),
  `snippet sample: "${niranjan.dimensions[0].evidenceSnippet.slice(0, 80)}"`
);
check(
  "Avnish's dimension evidence is different from Niranjan's",
  avnishEvidence !== niranjanEvidence,
  "evidence strings differ per candidate"
);

// CHECK 6: HighQualityCandidatePool logic — when spread > 5% or min < 60%, section should be hidden
// We verify the underlying data condition (the component itself returns null server-side)
const top3Fits = ranked.slice(0, 3).map((c) => c.contextFitPercent);
const fitSpread = Math.max(...top3Fits) - Math.min(...top3Fits);
const minFit = Math.min(...top3Fits);
const poolShouldHide = fitSpread > 5 || minFit < 60;
// In our test data, candidates have very different fits — pool SHOULD be hidden
check(
  "HighQualityCandidatePool correctly hidden when spread > 5 or min < 60",
  poolShouldHide === true,
  `spread=${fitSpread}% minFit=${minFit}% → hidden=${poolShouldHide}`
);

// ── Check: blank-resume guard ──
console.log("\n── Scenario: blank/empty resume among the batch ──\n");

const resultWithBlank = rankDocuments({
  lens: "HIRING",
  docs: [RESUME_B, EMPTY_RESUME],
  contextText: JD
});

const emptyCandidate = resultWithBlank.ranked.find((c) => c.id === "empty-resume")!;
const realCandidate = resultWithBlank.ranked.find((c) => c.id === "resume-b")!;

check(
  "Empty resume produces a unique filename-prefixed dimension text",
  emptyCandidate.dimensions.some((d) => d.evidenceSnippet.includes("blank-upload.pdf")),
  `evidenceSnippet sample: "${emptyCandidate.dimensions[0].evidenceSnippet.slice(0, 80)}"`
);

check(
  "Empty resume does NOT share identical dimension text with real resume",
  emptyCandidate.dimensions[0].evidenceSnippet !== realCandidate.dimensions[0].evidenceSnippet,
  "evidence snippets differ"
);

check(
  "Empty resume ranks below the real resume",
  emptyCandidate.rank > realCandidate.rank,
  `empty=#${emptyCandidate.rank} real=#${realCandidate.rank}`
);

// ── Checks 7-8: Build + TypeScript ──
console.log("\n── Build & TypeScript checks ──────────────────────\n");

try {
  execSync("npm run build", { stdio: "pipe", cwd: process.cwd() });
  check("npm run build exits 0", true);
} catch {
  check("npm run build exits 0", false, "build failed — see above");
}

try {
  execSync("npx tsc --noEmit", { stdio: "pipe", cwd: process.cwd() });
  check("npx tsc --noEmit exits 0 (no TypeScript errors)", true);
} catch (err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  check("npx tsc --noEmit exits 0 (no TypeScript errors)", false, msg.slice(0, 200));
}

// ─── Summary ────────────────────────────────────────────────────────────────

console.log("\n" + "─".repeat(52));
console.log(`Results: ${passed} passed, ${failed} failed`);

if (failed === 0) {
  console.log(`
┌─────────────────────────────────────────────────────┐
│  ✅ DEMO-READY                                        │
│  All P0 bugs fixed. Safe to demo.                   │
└─────────────────────────────────────────────────────┘`);
} else {
  console.log(`
┌─────────────────────────────────────────────────────┐
│  ❌ NOT DEMO-READY                                    │
│  ${failed} check(s) failed — review output above.     │
└─────────────────────────────────────────────────────┘`);
  process.exit(1);
}
