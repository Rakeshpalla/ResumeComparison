import { callClaudeJson, isClaudeEnabled } from "./claudeClient";
import { callGeminiJson } from "./geminiClient";
import type { StrictDocumentInput } from "../strictDecisionComparison";
import type { RankedDocument, RecommendationStrength } from "../multiDocRanking";

type AiRankingResult = {
  ranked: RankedDocument[];
  recommendation: {
    strength: RecommendationStrength;
    headline: string;
    subtext: string;
  };
};

const DIMENSIONS = [
  "Role Fit",
  "Scope & Seniority",
  "Evidence & Metrics",
  "Ownership & Leadership",
  "Clarity & Structure",
  "Risk Signals"
] as const;

// System prompt: the rubric. Static across calls so prompt caching kicks in.
const SYSTEM_PROMPT = `You are a senior technical recruiter with 15+ years of experience screening engineering, product, and design candidates. You are rigorous, evidence-based, and skeptical of unsupported claims.

Your job: score each resume on 6 dimensions, rank them, and produce defensible interview kits.

SCORING RUBRIC (each dimension 1-5):

1. **Role Fit** — does the candidate's actual experience match the role described?
   - 5: Held this exact role with quantified outcomes
   - 4: Closely adjacent role (e.g., Senior PM → Group PM); transferable skills proven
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
   - 5: 5+ quantified achievements with baseline, delta, and timeframe (e.g., "reduced p99 latency from 800ms to 120ms over 3 months")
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
   - 4: Minor concerns (one short stint, mild buzzword usage)
   - 3: Some red flags worth verifying (gap, role mismatch)
   - 2: Multiple red flags (multiple short stints, vague claims, employment gap)
   - 1: Severe issues (career inconsistencies, exaggerated claims, missing details)

CRITICAL RULES:
- Base every score on specific evidence FROM THE RESUME — quote or paraphrase real bullets
- If a candidate's resume doesn't mention something, that's an automatic ceiling on related dimensions
- Do NOT give 5/5 generously — most resumes score 3 on most dimensions
- A polished resume for an unrelated role gets HIGH Clarity but LOW Role Fit — don't conflate them
- For Risk Signals, look for: employment gaps without explanation, multiple <12-month stints, vague claims like "various tools" or "familiar with X", missing dates, generic buzzwords
- contextFitPercent must reflect SEMANTIC overlap with the JD, not just keyword presence (e.g., "payments" matches "fintech")

OUTPUT FORMAT (raw JSON, no markdown):
{
  "ranked": [
    {
      "id": "<document id>",
      "filename": "<filename>",
      "rank": <1-based, 1 = best>,
      "total": <sum of 6 dimension scores, 6-30>,
      "clarity": <integer 1-5, same as Clarity & Structure dim>,
      "riskHygiene": <integer 1-5, same as Risk Signals dim>,
      "contextFitPercent": <0-100>,
      "matchedKeywords": ["<JD requirement candidate clearly satisfies>"],
      "missingKeywords": ["<JD requirement candidate doesn't address>"],
      "dimensions": [
        { "dimension": "Role Fit", "score": <1-5>, "evidenceSnippet": "<direct quote/paraphrase from resume>", "scoreReason": "<one sentence explaining the score, citing specific evidence>" },
        { "dimension": "Scope & Seniority", "score": <1-5>, "evidenceSnippet": "<quote>", "scoreReason": "<reason>" },
        { "dimension": "Evidence & Metrics", "score": <1-5>, "evidenceSnippet": "<quote>", "scoreReason": "<reason>" },
        { "dimension": "Ownership & Leadership", "score": <1-5>, "evidenceSnippet": "<quote>", "scoreReason": "<reason>" },
        { "dimension": "Clarity & Structure", "score": <1-5>, "evidenceSnippet": "<observation>", "scoreReason": "<reason>" },
        { "dimension": "Risk Signals", "score": <1-5>, "evidenceSnippet": "<red flags found, or 'none'>", "scoreReason": "<reason, higher = safer>" }
      ],
      "risks": [
        { "riskType": "<short label e.g. 'Employment gap', 'Vague claims', 'Role mismatch'>", "level": "High" | "Medium" | "Low", "bullets": ["<specific observation grounded in the resume>"] }
      ],
      "interviewKit": {
        "verifyQuestions": ["<targeted question that probes the weakest dimension, citing the specific claim>"],
        "proofRequests": ["<concrete artifact or proof to request>"]
      }
    }
  ],
  "recommendation": {
    "strength": "strong" | "moderate" | "weak" | "none",
    "headline": "<one line headline>",
    "subtext": "<2-3 sentence rationale: who wins, by how much, why, and caveats>"
  }
}

RECOMMENDATION STRENGTH:
- "strong" — top candidate total >= 27 AND gap >= 4 AND contextFitPercent >= 60
- "moderate" — top candidate total >= 23 AND gap >= 3
- "weak" — gap <= 2 OR top total < 23 (any setup where there's no clear winner)
- "none" — top total < 18, OR contextFitPercent < 20 (none of these resumes match the role)`;

function buildUserMessage(docs: StrictDocumentInput[], contextText: string): string {
  const jdSection = contextText.trim()
    ? `JOB DESCRIPTION:\n"""\n${contextText.slice(0, 4000)}\n"""\n\n`
    : "No job description provided — evaluate resumes on general quality and signal absence of role-specific context in the recommendation.\n\n";

  const resumesSections = docs
    .map(
      (doc, i) =>
        `RESUME ${i + 1} (id: "${doc.id}", filename: "${doc.filename}"):\n"""\n${doc.normalizedText.slice(0, 15000)}\n"""`
    )
    .join("\n\n");

  return `${jdSection}${resumesSections}\n\nScore and rank these candidates per your rubric. Return only valid JSON.`;
}

function sanitizeResult(result: AiRankingResult, docs: StrictDocumentInput[]): AiRankingResult {
  const docIds = new Set(docs.map((d) => d.id));

  const ranked = result.ranked
    .filter((r) => docIds.has(r.id))
    .map((r, idx) => ({
      ...r,
      rank: idx + 1,
      total: Math.max(0, Math.min(30, Number(r.total) || 0)),
      clarity: Math.max(1, Math.min(5, Number(r.clarity) || 3)),
      riskHygiene: Math.max(1, Math.min(5, Number(r.riskHygiene) || 3)),
      contextFitPercent: Math.max(0, Math.min(100, Number(r.contextFitPercent) || 50)),
      matchedKeywords: Array.isArray(r.matchedKeywords) ? r.matchedKeywords : [],
      missingKeywords: Array.isArray(r.missingKeywords) ? r.missingKeywords : [],
      dimensions: Array.isArray(r.dimensions) ? r.dimensions.map((d) => ({
        dimension: d.dimension || "Unknown",
        score: Math.max(1, Math.min(5, Number(d.score) || 3)),
        evidenceSnippet: d.evidenceSnippet || "",
        scoreReason: d.scoreReason || ""
      })) : [],
      risks: Array.isArray(r.risks) ? r.risks : [],
      interviewKit: {
        verifyQuestions: Array.isArray(r.interviewKit?.verifyQuestions) ? r.interviewKit.verifyQuestions : [],
        proofRequests: Array.isArray(r.interviewKit?.proofRequests) ? r.interviewKit.proofRequests : []
      }
    }));

  const returnedIds = new Set(ranked.map((r) => r.id));
  for (const doc of docs) {
    if (!returnedIds.has(doc.id)) {
      ranked.push({
        id: doc.id,
        filename: doc.filename,
        rank: ranked.length + 1,
        total: 0,
        clarity: 1,
        riskHygiene: 1,
        contextFitPercent: 0,
        matchedKeywords: [],
        missingKeywords: [],
        dimensions: DIMENSIONS.map((d) => ({ dimension: d, score: 1, evidenceSnippet: "Not analyzed", scoreReason: "Not returned by AI" })),
        risks: [],
        interviewKit: { verifyQuestions: [], proofRequests: [] }
      });
    }
  }

  const validStrengths: RecommendationStrength[] = ["strong", "moderate", "weak", "none"];
  const strength = validStrengths.includes(result.recommendation?.strength)
    ? result.recommendation.strength
    : "weak";

  return {
    ranked,
    recommendation: {
      strength,
      headline: result.recommendation?.headline || "Analysis complete",
      subtext: result.recommendation?.subtext || ""
    }
  };
}

export async function aiRankDocuments(params: {
  docs: StrictDocumentInput[];
  contextText: string;
}): Promise<AiRankingResult | null> {
  const { docs, contextText } = params;
  const user = buildUserMessage(docs, contextText);

  // Prefer Claude when configured; fall back to Gemini if not
  let raw: AiRankingResult | null = null;
  if (isClaudeEnabled()) {
    raw = await callClaudeJson<AiRankingResult>({
      system: SYSTEM_PROMPT,
      user,
      maxTokens: 8192,
      timeoutMs: 45_000
    });
  }

  if (!raw) {
    // Gemini fallback uses the old single-prompt format
    const legacyPrompt = `${SYSTEM_PROMPT}\n\n${user}`;
    raw = await callGeminiJson<AiRankingResult>(legacyPrompt);
  }

  if (!raw || !Array.isArray(raw.ranked)) return null;
  return sanitizeResult(raw, docs);
}
