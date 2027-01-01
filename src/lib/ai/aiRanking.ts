import { createHash } from "crypto";
import { z } from "zod";
import { MIN_RESUME_TEXT_CHARS } from "../extractionErrors";
import { callClaudeJson, isClaudeEnabled, MODEL } from "./claudeClient";
import { callGeminiJsonWithModel } from "./geminiClient";
import type { StrictDocumentInput } from "../strictDecisionComparison";
import type { RankedDocument, ScoringEngine } from "../multiDocRanking";
import { finishRanking, tidyChecklist, type JobRequirement, type Recommendation, type RequirementResult } from "../overallScore";

/** A normal scoring call takes about 10-15s; allow slow ones, and leave room to retry. */
const AI_ATTEMPT_TIMEOUT_MS = 25_000;
/** All attempts for one resume. Must stay below the score route's 60s limit. */
export const AI_DEADLINE_MS = 50_000;

type AiRankingResult = {
  ranked: RankedDocument[];
  /** Resumes the AI could not score, so they are left out of the ranking. */
  unscored: { id: string; filename: string }[];
  /** False when there was no job description, or it stated no requirements. */
  jobUsed: boolean;
  recommendation: Recommendation;
};

// Per-resume scoring result (what Claude returns for a SINGLE resume).
type AiPerResumeScore = {
  total: number;
  clarity: number;
  riskHygiene: number;
  /** One result per checklist item, in checklist order. Empty when there is no job description. */
  requirements: RequirementResult[];
  dimensions: {
    dimension: string;
    score: number;
    evidenceSnippet: string;
    scoreReason: string;
  }[];
  risks: { riskType: string; level: "High" | "Medium" | "Low"; bullets: string[] }[];
  interviewKit: { verifyQuestions: string[]; proofRequests: string[] };
};

/** How many requirements the AI may suggest. The recruiter can add more. */
const MAX_SUGGESTED = 12;

const CHECKLIST_PROMPT = `You turn a job description into a short checklist for reading resumes.

RULES:
- List only requirements the job description states. Never add one it does not mention, even if it is usual for the role.
- A job description can be a few keywords. Then each keyword is one requirement.
- Each item must be something a resume can show: a skill, a kind of experience, a number of years, a qualification or a responsibility.
- One idea per item, at most 12 words, in the job description's own words. Merge repeats. At most ${MAX_SUGGESTED} items, most important first.
- "must" is false only when the text says it is preferred, a bonus or nice to have. Otherwise it is true.
- Leave out pay, benefits, location, company information and how to apply.
- If the text states no requirements at all, return an empty list.

OUTPUT (raw JSON only, no markdown):
{ "requirements": [ { "text": "<requirement>", "must": true } ] }`;

const DIMENSIONS = [
  "Role Fit",
  "Scope & Seniority",
  "Evidence & Metrics",
  "Ownership & Leadership",
  "Clarity & Structure",
  "Risk Signals"
] as const;

// System prompt: the rubric. Static across calls so Claude prompt-caching kicks
// in after the first call within a 5-minute window — massive savings when scoring
// many resumes against the same JD.
const SYSTEM_PROMPT = `You are a senior technical recruiter with 15+ years of experience screening engineering, product, and design candidates. You are rigorous, evidence-based, and skeptical of unsupported claims.

Your job: check ONE resume against a fixed checklist, score it on 6 dimensions, and produce a defensible interview kit.

CHECKLIST (one result for every numbered item, using its number as the id):
- "met": the work history, projects or qualifications clearly show it
- "partly": related or weaker experience, or it is only listed as a skill with nothing to back it up
- "missing": nothing in the resume supports it
The recruiter wrote the final checklist. It overrides the job description, and every item is required even if the job description never mentions it.
Judge meaning, not exact words ("payments" can support "fintech"). For met and partly, "evidence" must be copied word for word from the resume. For missing, leave it empty. "note" says what the resume shows or lacks for that item, in at most 12 words. It is only about the resume: never comment on the job or on whether the item is needed.

SCORING RUBRIC (each dimension 1-5):

1. **Role Fit** — does the candidate's actual experience match the role described?
   - 5: Held this exact role with quantified outcomes
   - 4: Closely adjacent role; transferable skills proven
   - 3: Related role but missing key responsibilities of target role
   - 2: Mentions the title or skills but no proof of doing the work
   - 1: Different field entirely

2. **Scope & Seniority** — how much did this person actually own?
   - 5: Led large teams (10+) or owned multi-million $ initiatives with named outcomes
   - 4: Led small teams or projects with clear business impact
   - 3: Senior IC contributions on important projects
   - 2: Execution role with limited ownership signals
   - 1: Junior or unclear scope

3. **Evidence & Metrics** — are claims backed by concrete numbers?
   - 5: 5+ quantified achievements with baseline, delta, and timeframe
   - 4: 3+ quantified outcomes, mostly with context
   - 3: Some metrics but lacking baselines or attribution
   - 2: Vague claims ("improved performance", "increased revenue")
   - 1: No numbers at all

4. **Ownership & Leadership** — did they drive decisions or just execute?
   - 5: Clear evidence of strategic decisions, cross-functional leadership, mentoring
   - 4: Owned significant initiatives end-to-end
   - 3: Led specific projects under a manager
   - 2: Executed others' decisions
   - 1: No leadership signals

5. **Clarity & Structure** — is the resume well-organized and easy to screen?
   - 5: Clean sections, consistent dates, tight bullets, no fluff
   - 4: Mostly clean with minor formatting issues
   - 3: Readable but dense or inconsistent
   - 2: Poor structure, hard to find key info
   - 1: Disorganized, missing dates, walls of text

6. **Risk Signals** — HIGHER score = SAFER candidate (fewer red flags)
   - 5: Clean tenure, no unexplained gaps, specific claims, no buzzword inflation
   - 4: Minor concerns
   - 3: Some red flags worth verifying
   - 2: Multiple red flags (short stints, vague claims, employment gap)
   - 1: Severe issues (exaggerated claims, missing details, inconsistencies)

CRITICAL RULES:
- Base every score on specific evidence FROM THE RESUME — quote real bullets
- Do NOT give 5/5 generously — most resumes score 3 on most dimensions
- A polished resume for an unrelated role gets HIGH Clarity but LOW Role Fit
- Keep it short: evidenceSnippet max 15 words, scoreReason max 20 words, evidence max 15 words, at most 3 risks with 1 bullet each, 3 verifyQuestions and 2 proofRequests (max 25 words each)
- Do not add, skip or reword checklist items

OUTPUT (raw JSON only, no markdown):
{
  "total": <sum of 6 dimension scores, 6-30>,
  "clarity": <1-5, same as Clarity & Structure>,
  "riskHygiene": <1-5, same as Risk Signals>,
  "requirements": [
    { "id": <item number>, "status": "met" | "partly" | "missing", "evidence": "<exact quote or empty>", "note": "<why>" }
  ],
  "dimensions": [
    { "dimension": "Role Fit", "score": <1-5>, "evidenceSnippet": "<quote from resume>", "scoreReason": "<one sentence with specifics>" },
    { "dimension": "Scope & Seniority", "score": <1-5>, "evidenceSnippet": "<quote>", "scoreReason": "<reason>" },
    { "dimension": "Evidence & Metrics", "score": <1-5>, "evidenceSnippet": "<quote>", "scoreReason": "<reason>" },
    { "dimension": "Ownership & Leadership", "score": <1-5>, "evidenceSnippet": "<quote>", "scoreReason": "<reason>" },
    { "dimension": "Clarity & Structure", "score": <1-5>, "evidenceSnippet": "<observation>", "scoreReason": "<reason>" },
    { "dimension": "Risk Signals", "score": <1-5>, "evidenceSnippet": "<red flags or 'none'>", "scoreReason": "<reason>" }
  ],
  "risks": [
    { "riskType": "<short label>", "level": "High" | "Medium" | "Low", "bullets": ["<specific observation>"] }
  ],
  "interviewKit": {
    "verifyQuestions": ["<targeted question citing a specific claim>"],
    "proofRequests": ["<concrete artifact to request>"]
  }
}`;

function buildUserMessageForResume(doc: StrictDocumentInput, contextText: string, checklist: JobRequirement[]): string {
  const jdSection =
    checklist.length > 0
      ? `JOB DESCRIPTION:\n"""\n${contextText.slice(0, 4000)}\n"""\n\nCHECKLIST (the recruiter requires every item):\n${checklist.map((r, i) => `${i + 1}. ${r.text}`).join("\n")}\n\n`
      : 'No job requirements provided — evaluate on general resume quality and return an empty "requirements" list.\n\n';

  return `${jdSection}RESUME (filename: "${doc.filename}"):\n"""\n${doc.normalizedText.slice(0, 12000)}\n"""\n\nScore this resume per the rubric. Return only valid JSON.`;
}

const checklistSchema = z.object({
  requirements: z.array(z.object({ text: z.string().trim().min(1).max(200), must: z.boolean().catch(true) }))
});

/** The requirements in a job description, read once so every candidate is checked against the same list. */
export async function readJobRequirements(contextText: string): Promise<JobRequirement[] | null> {
  const user = `JOB DESCRIPTION:\n"""\n${contextText.slice(0, 12000)}\n"""\n\nReturn only valid JSON.`;
  const validate = (raw: unknown) => {
    const parsed = checklistSchema.safeParse(raw);
    return parsed.success ? tidyChecklist(parsed.data.requirements).slice(0, MAX_SUGGESTED) : null;
  };
  if (isClaudeEnabled()) {
    const list = await callClaudeJson<JobRequirement[]>({ system: CHECKLIST_PROMPT, user, maxTokens: 1500, timeoutMs: 15_000, deadlineMs: 30_000, validate });
    if (list) return list;
  }
  const gemini = await callGeminiJsonWithModel<unknown>(`${CHECKLIST_PROMPT}\n\n${user}`);
  return gemini && validate(gemini.data);
}

const perResumeSchema = z.object({
  requirements: z
    .array(
      z.object({
        id: z.coerce.number(),
        status: z.enum(["met", "partly", "missing"]),
        evidence: z.string().nullish(),
        note: z.string().nullish()
      })
    )
    .nullish(),
  dimensions: z.array(
    z.object({
      dimension: z.string(),
      score: z.number().min(1).max(5),
      evidenceSnippet: z.string().catch(""),
      scoreReason: z.string().catch("")
    })
  ),
  risks: z
    .array(
      z.object({
        riskType: z.string(),
        level: z.enum(["High", "Medium", "Low"]),
        bullets: z.array(z.string())
      })
    )
    .catch([]),
  interviewKit: z
    .object({ verifyQuestions: z.array(z.string()).catch([]), proofRequests: z.array(z.string()).catch([]) })
    .catch({ verifyQuestions: [], proofRequests: [] })
});

const SAYS_NOT_NEEDED = /\birrelevant\b|\b(not|or) (relevant|required|needed|necessary)\b/i;

/**
 * Accept an AI answer only if every score is really there. A missing or out-of-range score
 * rejects the answer (so it is retried) instead of being replaced by a made-up default.
 */
export function parsePerResumeScore(raw: unknown, checklist: JobRequirement[]): AiPerResumeScore | null {
  const parsed = perResumeSchema.safeParse(raw);
  if (!parsed.success) return null;
  const data = parsed.data;

  const dimensions: AiPerResumeScore["dimensions"] = [];
  for (const name of DIMENSIONS) {
    const found = data.dimensions.find((d) => d.dimension === name);
    if (!found) return null;
    dimensions.push(found);
  }
  const requirements: RequirementResult[] = [];
  for (const [i, item] of checklist.entries()) {
    const found = data.requirements?.find((r) => r.id === i + 1);
    if (!found) return null;
    const evidence = found.status === "missing" ? "" : found.evidence?.trim() ?? "";
    // Full credit needs something from the resume to point at.
    const status = found.status === "met" && !evidence ? "partly" : found.status;
    const note = found.note?.trim() ?? "";
    // The recruiter decides what the job needs, so a remark that an item isn't needed is dropped.
    requirements.push({ ...item, status, evidence, note: status === "missing" && SAYS_NOT_NEEDED.test(note) ? "" : note });
  }

  const scoreOf = (name: (typeof DIMENSIONS)[number]) => dimensions[DIMENSIONS.indexOf(name)].score;
  return {
    ...data,
    dimensions,
    // Add the scores up here rather than trusting the model's arithmetic.
    total: dimensions.reduce((sum, d) => sum + d.score, 0),
    clarity: scoreOf("Clarity & Structure"),
    riskHygiene: scoreOf("Risk Signals"),
    requirements
  };
}

/** One resume's AI score, as it is saved. */
export type SavedScore = { score: AiPerResumeScore; engine: ScoringEngine };

/**
 * Identifies the question put to the AI for one job. Any change to the job, rubric or model changes the
 * key, so an old score is never reused. A resume's own text never changes once it has been read.
 */
export function jobKeyFor(contextText: string): string {
  const question = buildUserMessageForResume({ id: "", filename: "", normalizedText: "", attributes: [] }, contextText, [{ text: contextText, must: true }]);
  return createHash("sha256").update([MODEL, SYSTEM_PROMPT, CHECKLIST_PROMPT, question].join("\0")).digest("hex");
}

/**
 * Identifies scores made with one version of the checklist. Must-have or nice-to-have is left out on
 * purpose: it only changes the arithmetic, so changing it needs no new AI scoring.
 */
export function scoreKeyFor(jobKey: string, checklist: JobRequirement[]): string {
  return createHash("sha256").update(JSON.stringify([jobKey, ...checklist.map((r) => r.text)])).digest("hex");
}

export async function scoreOneResume(doc: StrictDocumentInput, contextText: string, checklist: JobRequirement[]): Promise<SavedScore | null> {
  if (doc.normalizedText.trim().length < MIN_RESUME_TEXT_CHARS) {
    console.warn("[ai] skipped resume with too little text", { documentId: doc.id });
    return null;
  }
  const started = Date.now();
  const user = buildUserMessageForResume(doc, contextText, checklist);
  const validate = (raw: unknown) => parsePerResumeScore(raw, checklist);

  if (isClaudeEnabled()) {
    const score = await callClaudeJson<AiPerResumeScore>({
      system: SYSTEM_PROMPT,
      user,
      maxTokens: 4096,
      timeoutMs: AI_ATTEMPT_TIMEOUT_MS,
      deadlineMs: AI_DEADLINE_MS,
      validate
    });
    if (score) return { score, engine: "claude" };
  }

  // Fall through to Gemini (legacy single-prompt format)
  const legacyPrompt = `${SYSTEM_PROMPT}\n\n${user}`;
  const geminiResult = await callGeminiJsonWithModel<unknown>(legacyPrompt, AI_ATTEMPT_TIMEOUT_MS, AI_DEADLINE_MS - (Date.now() - started));
  const score = geminiResult && validate(geminiResult.data);
  if (!score) return null;
  return { score, engine: geminiResult.modelName };
}

/** Rank the resumes that have an AI score. Returns null when fewer than two do, so the caller uses the rules for all. */
export function rankScored(params: {
  docs: { id: string; filename: string }[];
  scores: Map<string, SavedScore>;
  /** The checklist as it is now, for which items are must-haves. */
  checklist: JobRequirement[];
}): AiRankingResult | null {
  const { docs, scores, checklist } = params;
  const results = docs.map((doc) => scores.get(doc.id) ?? null);
  if (results.filter((r) => r !== null).length < 2) return null;

  // A resume the AI couldn't score is reported by name, never given a placeholder score.
  const unscored = docs
    .filter((_, i) => results[i] === null)
    .map((doc) => ({ id: doc.id, filename: doc.filename }));

  const ranked: RankedDocument[] = docs.flatMap((doc, i) => {
    const result = results[i];
    if (!result) return [];
    const s = result.score;
    const requirements = s.requirements.map((q, n) => ({ ...q, must: checklist[n]?.must ?? q.must }));
    return [
      {
        id: doc.id,
        filename: doc.filename,
        rank: 0, // set after sort
        total: s.total,
        clarity: s.clarity,
        riskHygiene: s.riskHygiene,
        contextFitPercent: 0, // set by finishRanking
        requirements,
        matchedKeywords: requirements.filter((q) => q.status !== "missing").map((q) => q.text),
        missingKeywords: requirements.filter((q) => q.status === "missing").map((q) => q.text),
        dimensions: s.dimensions,
        risks: s.risks,
        interviewKit: s.interviewKit,
        scoringEngine: result.engine
      }
    ];
  });

  // Among equal scores, the clearer and lower-risk resume is listed first.
  ranked.sort((a, b) => b.total - a.total || b.clarity - a.clarity || b.riskHygiene - a.riskHygiene);
  // Text with no requirements in it can't be matched, so those resumes are ranked on strength alone.
  const jobUsed = results.some((r) => r !== null && r.score.requirements.length > 0);

  return { ...finishRanking(ranked, jobUsed), unscored, jobUsed };
}
