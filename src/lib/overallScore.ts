import type { RankedDocument, RecommendationStrength } from "./multiDocRanking";

/**
 * One score per candidate, out of 100, that anyone can add up by hand:
 * up to 70 points for the job's requirements, plus the 30-point resume strength total.
 */
export const JOB_POINTS = 70;
export const STRENGTH_POINTS = 30;
export const GOOD_SCORE = 60;
export const PARTIAL_SCORE = 40;

export type JobRequirement = { text: string; must: boolean };
export type RequirementStatus = "met" | "partly" | "missing";
export type RequirementResult = JobRequirement & {
  status: RequirementStatus;
  evidence: string;
  note: string;
  /** The server found the evidence word for word in the resume. */
  evidenceInResume?: boolean;
};

const CREDIT: Record<RequirementStatus, number> = { met: 1, partly: 0.5, missing: 0 };
/** A must-have counts double. */
const weight = (r: JobRequirement) => (r.must ? 2 : 1);

/** Share of the checklist met, 0 to 1. */
export function requirementShare(results: RequirementResult[]): number {
  const total = results.reduce((sum, r) => sum + weight(r), 0);
  return total === 0 ? 0 : results.reduce((sum, r) => sum + weight(r) * CREDIT[r.status], 0) / total;
}

export type Recommendation = { strength: RecommendationStrength; headline: string; subtext: string };

/**
 * Add the points up, put the best score first, and give equal scores the same rank.
 * Candidates that arrive in a better order keep it among equals.
 */
export function finishRanking(documents: RankedDocument[], hasJob: boolean): { ranked: RankedDocument[]; recommendation: Recommendation } {
  const ranked = documents.map((d) => {
    if (!hasJob) return { ...d, jobPoints: undefined, overall: undefined };
    const share = d.requirements ? requirementShare(d.requirements) : d.contextFitPercent / 100;
    const jobPoints = Math.round(share * JOB_POINTS);
    return { ...d, contextFitPercent: Math.round(share * 100), jobPoints, overall: jobPoints + d.total };
  });
  const scoreOf = (d: RankedDocument) => d.overall ?? d.total;
  ranked.sort((a, b) => scoreOf(b) - scoreOf(a) || (b.jobPoints ?? 0) - (a.jobPoints ?? 0));
  ranked.forEach((d, i) => {
    d.rank = i > 0 && scoreOf(ranked[i - 1]) === scoreOf(d) ? ranked[i - 1].rank : i + 1;
  });
  return { ranked, recommendation: recommend(ranked.map(scoreOf), hasJob) };
}

function recommend(scores: number[], hasJob: boolean): Recommendation {
  if (scores.length === 0) return { strength: "none", headline: "No candidates analyzed", subtext: "" };
  const [top, second = 0] = scores;
  const lead = top - second;
  if (hasJob && top < PARTIAL_SCORE) {
    return {
      strength: "none",
      headline: "None of these resumes match the job well",
      subtext: `The highest score is ${top} out of 100. Check the requirements each person is missing before you interview anyone.`
    };
  }
  if (!hasJob && top < 18) {
    return { strength: "none", headline: "No strong candidates found", subtext: "None of these resumes show enough measurable results to recommend." };
  }
  if (lead <= (hasJob ? 4 : 2)) {
    return { strength: "weak", headline: "The top candidates are nearly tied", subtext: "Treat them as equal and compare the details." };
  }
  if (top >= (hasJob ? GOOD_SCORE : 23)) {
    return { strength: "strong", headline: "One candidate is clearly ahead", subtext: `The lead is ${lead} points.` };
  }
  return { strength: "moderate", headline: "One candidate is ahead", subtext: `The lead is ${lead} points.` };
}

export type Tone = "ok" | "warn" | "bad";

/** A word for the score, so the number is never read on its own. */
export function resultLabel(c: { total: number; overall?: number }): { label: string; tone: Tone } {
  if (c.overall !== undefined) {
    if (c.overall >= 75) return { label: "Strong match", tone: "ok" };
    if (c.overall >= GOOD_SCORE) return { label: "Good match", tone: "ok" };
    if (c.overall >= PARTIAL_SCORE) return { label: "Partial match", tone: "warn" };
    return { label: "Weak match", tone: "bad" };
  }
  if (c.total >= 27) return { label: "Strong", tone: "ok" };
  if (c.total >= 23) return { label: "Good", tone: "ok" };
  if (c.total >= 18) return { label: "Fair", tone: "warn" };
  if (c.total >= 13) return { label: "Weak", tone: "bad" };
  return { label: "Very weak", tone: "bad" };
}

export const STATUS_LABEL: Record<RequirementStatus, string> = { met: "Met", partly: "Partly met", missing: "Not found" };

/** "2 of 5 requirements met, 1 partly" */
export function requirementSummary(results: RequirementResult[]): string {
  const count = (status: RequirementStatus) => results.filter((r) => r.status === status).length;
  const partly = count("partly");
  return `${count("met")} of ${results.length} requirements met${partly ? `, ${partly} partly` : ""}`;
}

/** Drop blanks and repeats, so each requirement counts once. */
export function tidyChecklist(items: JobRequirement[]): JobRequirement[] {
  const seen = new Set<string>();
  return items.flatMap(({ text, must }) => {
    const tidy = text.replace(/\s+/g, " ").trim();
    const key = tidy.toLowerCase();
    if (!tidy || seen.has(key)) return [];
    seen.add(key);
    return [{ text: tidy, must }];
  });
}
