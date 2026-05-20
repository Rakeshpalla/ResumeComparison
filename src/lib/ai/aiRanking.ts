import { callClaudeJson, isClaudeEnabled } from "./claudeClient";
import { callGeminiJsonWithModel } from "./geminiClient";
import type { StrictDocumentInput } from "../strictDecisionComparison";
import type { RankedDocument, RecommendationStrength, ScoringEngine } from "../multiDocRanking";

type AiRankingResult = {
  ranked: RankedDocument[];
  recommendation: {
    strength: RecommendationStrength;
    headline: string;
    subtext: string;
  };
};

// Per-resume scoring result (what Claude returns for a SINGLE resume).
type AiPerResumeScore = {
  total: number;
  clarity: number;
  riskHygiene: number;
  contextFitPercent: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  dimensions: {
    dimension: string;
    score: number;
    evidenceSnippet: string;
    scoreReason: string;
  }[];
  risks: { riskType: string; level: "High" | "Medium" | "Low"; bullets: string[] }[];
  interviewKit: { verifyQuestions: string[]; proofRequests: string[] };
};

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

Your job: score ONE resume on 6 dimensions and produce a defensible interview kit.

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
- contextFitPercent must reflect SEMANTIC overlap with the JD (e.g., "payments" matches "fintech"), 0-100

OUTPUT (raw JSON only, no markdown):
{
  "total": <sum of 6 dimension scores, 6-30>,
  "clarity": <1-5, same as Clarity & Structure>,
  "riskHygiene": <1-5, same as Risk Signals>,
  "contextFitPercent": <0-100>,
  "matchedKeywords": ["<JD requirement candidate clearly satisfies>"],
  "missingKeywords": ["<JD requirement candidate doesn't address>"],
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

function buildUserMessageForResume(doc: StrictDocumentInput, contextText: string): string {
  const jdSection = contextText.trim()
    ? `JOB DESCRIPTION:\n"""\n${contextText.slice(0, 4000)}\n"""\n\n`
    : "No job description provided — evaluate on general resume quality. Set contextFitPercent to 50 and leave matchedKeywords/missingKeywords empty.\n\n";

  return `${jdSection}RESUME (filename: "${doc.filename}"):\n"""\n${doc.normalizedText.slice(0, 12000)}\n"""\n\nScore this resume per the rubric. Return only valid JSON.`;
}

function sanitizePerResumeScore(raw: AiPerResumeScore | null, doc: StrictDocumentInput): AiPerResumeScore | null {
  if (!raw || !Array.isArray(raw.dimensions)) return null;

  return {
    total: Math.max(0, Math.min(30, Number(raw.total) || 0)),
    clarity: Math.max(1, Math.min(5, Number(raw.clarity) || 3)),
    riskHygiene: Math.max(1, Math.min(5, Number(raw.riskHygiene) || 3)),
    contextFitPercent: Math.max(0, Math.min(100, Number(raw.contextFitPercent) || 50)),
    matchedKeywords: Array.isArray(raw.matchedKeywords) ? raw.matchedKeywords : [],
    missingKeywords: Array.isArray(raw.missingKeywords) ? raw.missingKeywords : [],
    dimensions: raw.dimensions.map((d) => ({
      dimension: d.dimension || "Unknown",
      score: Math.max(1, Math.min(5, Number(d.score) || 3)),
      evidenceSnippet: d.evidenceSnippet || "",
      scoreReason: d.scoreReason || ""
    })),
    risks: Array.isArray(raw.risks) ? raw.risks : [],
    interviewKit: {
      verifyQuestions: Array.isArray(raw.interviewKit?.verifyQuestions) ? raw.interviewKit.verifyQuestions : [],
      proofRequests: Array.isArray(raw.interviewKit?.proofRequests) ? raw.interviewKit.proofRequests : []
    }
  };
}

// Minimum characters of extracted resume text required to attempt AI scoring.
// Below this threshold the extraction failed (blank/encrypted/image-only file)
// and sending a blank resume to the LLM produces generic, identical scores.
const MIN_RESUME_TEXT_CHARS = 100;

async function scoreOneResume(
  doc: StrictDocumentInput,
  contextText: string
): Promise<{ score: AiPerResumeScore; engine: ScoringEngine } | null> {
  if (doc.normalizedText.trim().length < MIN_RESUME_TEXT_CHARS) {
    console.warn(`[ai] ${doc.filename}: extracted text too short (${doc.normalizedText.trim().length} chars) — skipping AI scoring`);
    return null;
  }
  const user = buildUserMessageForResume(doc, contextText);

  if (isClaudeEnabled()) {
    const raw = await callClaudeJson<AiPerResumeScore>({
      system: SYSTEM_PROMPT,
      user,
      maxTokens: 2048,
      timeoutMs: 11_000
    });
    const sanitized = sanitizePerResumeScore(raw, doc);
    if (sanitized) return { score: sanitized, engine: "claude" };
  }

  // Fall through to Gemini (legacy single-prompt format)
  const legacyPrompt = `${SYSTEM_PROMPT}\n\n${user}`;
  const geminiResult = await callGeminiJsonWithModel<AiPerResumeScore>(legacyPrompt);
  if (!geminiResult) return null;
  const sanitized = sanitizePerResumeScore(geminiResult.data, doc);
  if (!sanitized) return null;
  return { score: sanitized, engine: geminiResult.modelName as ScoringEngine };
}

function recommendationFor(ranked: RankedDocument[], contextUsed: boolean): { strength: RecommendationStrength; headline: string; subtext: string } {
  if (ranked.length === 0) {
    return { strength: "none", headline: "No candidates analyzed", subtext: "" };
  }
  const top = ranked[0];
  const second = ranked[1];
  const gap = second ? top.total - second.total : top.total;
  const topFit = top.contextFitPercent;

  if (contextUsed && topFit < 20) {
    return {
      strength: "none",
      headline: "None of these resumes match the job description",
      subtext: topFit === 0
        ? "Zero overlap between the JD and any resume. Source candidates with relevant domain experience."
        : `The strongest resume only overlaps ${topFit}% with the JD. Treat the #1 slot with caution.`
    };
  }
  if (top.total < 18) {
    return { strength: "none", headline: "No strong candidates found", subtext: "None of the uploaded resumes show enough quantified evidence to recommend." };
  }
  if (gap <= 2) {
    return { strength: "weak", headline: "Candidates are nearly tied", subtext: `Top two within ${gap} points — interview both.` };
  }
  if (top.total >= 27 && gap >= 4) {
    return { strength: "strong", headline: "Clear frontrunner identified", subtext: `${top.filename} leads by ${gap} points with strong evidence across dimensions.` };
  }
  if (top.total >= 23 && gap >= 3) {
    return { strength: "moderate", headline: "One candidate shows a meaningful lead", subtext: `${top.filename} leads by ${gap} points. Prioritize them but interview the runner-up.` };
  }
  return { strength: "weak", headline: "Slight edge, but not decisive", subtext: `Top candidate leads by ${gap} points — consider interviewing both.` };
}

export async function aiRankDocuments(params: {
  docs: StrictDocumentInput[];
  contextText: string;
}): Promise<AiRankingResult | null> {
  const { docs, contextText } = params;
  if (docs.length === 0) return null;

  // Parallelize: score every resume in its own Claude call. Prompt-caching on
  // the system prompt makes this cheap. With 25 resumes, total wall time is
  // ~max(per-call), not sum — typically 5-8s instead of 60s+.
  const results = await Promise.all(
    docs.map((doc) =>
      scoreOneResume(doc, contextText).catch((err) => {
        console.error(`[ai] scoring failed for ${doc.filename}:`, err instanceof Error ? err.message : err);
        return null;
      })
    )
  );

  // If EVERY call failed, signal full AI failure so the route can fall back to rule-based.
  const successCount = results.filter((r) => r !== null).length;
  if (successCount === 0) return null;

  // Build RankedDocument list. For resumes that failed AI, use a neutral 3/5
  // baseline so they still rank but get flagged as "Not scored by AI".
  const ranked: RankedDocument[] = docs.map((doc, i) => {
    const result = results[i];
    if (!result) {
      return {
        id: doc.id,
        filename: doc.filename,
        rank: 0, // set after sort
        total: 18, // neutral midpoint
        clarity: 3,
        riskHygiene: 3,
        contextFitPercent: 0,
        matchedKeywords: [],
        missingKeywords: [],
        dimensions: DIMENSIONS.map((d) => ({ dimension: d, score: 3, evidenceSnippet: "AI scoring failed for this resume", scoreReason: "Could not analyze — defaulting to neutral score" })),
        risks: [],
        interviewKit: { verifyQuestions: [], proofRequests: [] },
        scoringEngine: "rule_based" as const
      };
    }
    const s = result.score;
    return {
      id: doc.id,
      filename: doc.filename,
      rank: 0,
      total: s.total,
      clarity: s.clarity,
      riskHygiene: s.riskHygiene,
      contextFitPercent: s.contextFitPercent,
      matchedKeywords: s.matchedKeywords,
      missingKeywords: s.missingKeywords,
      dimensions: s.dimensions,
      risks: s.risks,
      interviewKit: s.interviewKit,
      scoringEngine: result.engine
    };
  });

  // Sort: Context Fit % desc → total dim score desc → quantified metrics desc
  ranked.sort((a, b) => {
    if (b.contextFitPercent !== a.contextFitPercent) return b.contextFitPercent - a.contextFitPercent;
    if (b.total !== a.total) return b.total - a.total;
    if (b.clarity !== a.clarity) return b.clarity - a.clarity;
    return b.riskHygiene - a.riskHygiene;
  });
  ranked.forEach((r, i) => { r.rank = i + 1; });

  return {
    ranked,
    recommendation: recommendationFor(ranked, contextText.trim().length > 0)
  };
}
