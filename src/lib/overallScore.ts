import type { RankedDocument, RecommendationStrength } from "./multiDocRanking";

/**
 * One score per candidate, out of 100, that anyone can add up by hand:
 * up to 70 points for the job's requirements, plus the 30-point resume strength total.
 */
export const JOB_POINTS = 70;
export const STRENGTH_POINTS = 30;
/** Must-haves carry at least this much of the job points when there are nice-to-haves too. */
export const MUST_POINTS = 50;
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
export type JobPart = { name: string; points: number; of: number };

/**
 * The job points, split so that a missing must-have always shows. Must-haves share at least 50 of the 70,
 * and more when there are many of them, so one is never worth less than two nice-to-haves.
 */
export function jobParts(results: RequirementResult[]): JobPart[] {
  const musts = results.filter((r) => r.must);
  const nices = results.filter((r) => !r.must);
  const mustOf =
    nices.length === 0 ? JOB_POINTS
    : musts.length === 0 ? 0
    : Math.max(MUST_POINTS, Math.round((JOB_POINTS * 2 * musts.length) / (2 * musts.length + nices.length)));
  const part = (name: string, items: RequirementResult[], of: number): JobPart[] =>
    items.length === 0 ? [] : [{ name, of, points: Math.round((of * items.reduce((sum, r) => sum + CREDIT[r.status], 0)) / items.length) }];
  return [...part("Must-haves", musts, mustOf), ...part("Nice-to-haves", nices, JOB_POINTS - mustOf)];
}

export const missingMusts = (results: RequirementResult[] = []) => results.filter((r) => r.must && r.status === "missing").map((r) => r.text);

/** Must-haves that no candidate's resume shows, even partly. */
export function mustsNobodyShows(ranked: { requirements?: RequirementResult[] }[]): string[] {
  const [first, ...rest] = ranked.map((c) => new Set(missingMusts(c.requirements)));
  return first ? [...first].filter((text) => rest.every((s) => s.has(text))) : [];
}

export const SCORE_RULE = `Must-haves carry at least ${MUST_POINTS} of the ${JOB_POINTS} points for the job, and partly met earns half.`;

export type Recommendation = { strength: RecommendationStrength; headline: string; subtext: string };

/**
 * Add the points up, put the best score first, and give equal scores the same rank.
 * Candidates that arrive in a better order keep it among equals.
 */
export function finishRanking(documents: RankedDocument[], hasJob: boolean): { ranked: RankedDocument[]; recommendation: Recommendation } {
  const ranked = documents.map((d) => {
    if (!hasJob) return { ...d, jobPoints: undefined, overall: undefined };
    const jobPoints = d.requirements
      ? jobParts(d.requirements).reduce((sum, p) => sum + p.points, 0)
      : Math.round((d.contextFitPercent / 100) * JOB_POINTS);
    return { ...d, contextFitPercent: Math.round((jobPoints / JOB_POINTS) * 100), jobPoints, overall: jobPoints + d.total };
  });
  const scoreOf = (d: RankedDocument) => d.overall ?? d.total;
  ranked.sort((a, b) => scoreOf(b) - scoreOf(a) || (b.jobPoints ?? 0) - (a.jobPoints ?? 0));
  ranked.forEach((d, i) => {
    d.rank = i > 0 && scoreOf(ranked[i - 1]) === scoreOf(d) ? ranked[i - 1].rank : i + 1;
  });
  const recommendation = recommend(ranked.map(scoreOf), hasJob);
  const noMusts = hasJob && ranked.length > 0 && ranked.every((d) => d.requirements?.some((r) => r.must) && d.requirements.every((r) => !r.must || r.status === "missing"));
  if (!noMusts) return { ranked, recommendation };
  return {
    ranked,
    recommendation: { strength: "none", headline: "None of these resumes shows a must-have", subtext: "They are still ranked on everything else, so you can compare them." }
  };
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

/** Each band starts at `from`, best first. */
export type Band = { from: number; label: string; tone: Tone };
export const JOB_BANDS: Band[] = [
  { from: 75, label: "Strong match", tone: "ok" },
  { from: GOOD_SCORE, label: "Good match", tone: "ok" },
  { from: PARTIAL_SCORE, label: "Partial match", tone: "warn" },
  { from: 0, label: "Weak match", tone: "bad" }
];
export const STRENGTH_BANDS: Band[] = [
  { from: 27, label: "Strong", tone: "ok" },
  { from: 23, label: "Good", tone: "ok" },
  { from: 18, label: "Fair", tone: "warn" },
  { from: 13, label: "Weak", tone: "bad" },
  { from: 0, label: "Very weak", tone: "bad" }
];

/** A word for the score, so the number is never read on its own. */
export function resultLabel(c: { total: number; overall?: number }): { label: string; tone: Tone } {
  const bands = c.overall === undefined ? STRENGTH_BANDS : JOB_BANDS;
  const { label, tone } = bands.find((b) => (c.overall ?? c.total) >= b.from) ?? bands[bands.length - 1];
  return { label, tone };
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
