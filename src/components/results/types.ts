import type { RequirementResult } from "../../lib/overallScore";

export type FileProblem = { filename: string; reason: string };

export type ComparisonResponse = {
  status: string;
  documents: { id: string; filename: string }[];
  rows: { key: string; displayName: string; values: Record<string, string> }[];
  error?: string;
  failedDocuments?: FileProblem[];
};

export type RankedCandidate = {
  id: string;
  filename: string;
  rank: number;
  total: number;
  contextFitPercent: number;
  /** Points for the job's requirements (0-70), and those plus `total` (0-100). Only with a job description. */
  jobPoints?: number;
  overall?: number;
  requirements?: RequirementResult[];
  matchedKeywords: string[];
  missingKeywords: string[];
  dimensions: {
    dimension: string;
    score: number;
    evidenceSnippet: string;
    scoreReason?: string;
    /** The server found this text word for word in the resume. */
    evidenceInResume?: boolean;
  }[];
  risks: { riskType: string; level: "High" | "Medium" | "Low"; bullets: string[] }[];
  interviewKit: { verifyQuestions: string[]; proofRequests: string[] };
};

export type RankResponse = {
  aiPowered: boolean;
  contextUsed: boolean;
  recommendation: { strength: string; headline: string; subtext: string };
  ranked: RankedCandidate[];
  scoringNotice?: string | null;
  unscoredDocuments?: { id: string; filename: string }[];
};
