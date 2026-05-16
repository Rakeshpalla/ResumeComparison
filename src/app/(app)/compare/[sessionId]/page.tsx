"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { DocumentAnalyzer } from "../../../../components/DocumentAnalyzer";
import { trackComparison, trackExport } from "../../../../lib/analytics-events";
import { motion } from "framer-motion";
import type React from "react";

// ─── Feature flags (safe rollback) ─────────────────────────────────────────
const FEATURE_FLAGS = {
  FIX_PERCENTAGE_BUG: true,
  SHOW_NEW_BANNER: true,
  SHOW_SPECIFIC_BADGES: true,
  SHOW_CONFIDENCE_INDICATORS: true,
  SHOW_HOW_WE_RANK: true,
  // Raw "23/30" totals confuse recruiters ("what's the denominator mean?").
  // Hide the number; surface only the qualitative verdict instead.
  HIDE_RAW_TOTAL: true,
  // When the JD has ~no overlap with any resume, refuse to call anyone a
  // "strong shortlist". Shows an "Off-target" verdict instead.
  JD_AWARE_VERDICT: true
};

// Threshold below which we treat the JD as unrelated to the resume.
// Empirically: typing "astronomy telescope" against PM resumes lands at 0%.
const JD_RELEVANCE_FLOOR = 20;

type ComparisonRow = {
  key: string;
  displayName: string;
  values: Record<string, string>;
};

type ComparisonResponse = {
  status: string;
  documents: { id: string; filename: string }[];
  rows: ComparisonRow[];
};

type RecommendationStrength = {
  strength: "strong" | "moderate" | "weak" | "none";
  headline: string;
  subtext: string;
};

type EnhancedTieBreakers = {
  criticalSkillMatchPercentage?: number | null;
  experienceYears?: number;
  quantifiedAchievementsCount?: number;
  educationLevel?: number;
  careerProgressionScore?: number;
};

type RankedCandidate = {
  id: string;
  filename: string;
  rank: number;
  total: number;
  clarity: number;
  riskHygiene: number;
  contextFitPercent: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  dimensions: { dimension: string; score: number; evidenceSnippet: string; scoreReason?: string }[];
  risks: { riskType: string; level: "High" | "Medium" | "Low"; bullets: string[] }[];
  interviewKit: { verifyQuestions: string[]; proofRequests: string[] };
  enhanced?: {
    tieBreakers?: EnhancedTieBreakers;
    confidenceMetrics?: { dataQualityScore?: number; matchCertainty?: string };
    differentiationFactors?: string[];
  };
};

type RankResponse = {
  status: string;
  lens: "HIRING";
  documentCount: number;
  contextUsed: boolean;
  contextKeywords: string[];
  recommendation: RecommendationStrength;
  ranked: RankedCandidate[];
};

type HiringUiResponse = {
  lens: "HIRING";
  candidates: { filename: string; candidateName: string }[];
  verdict: {
    winnerFilename: string;
    winnerCandidateName: string;
    loserFilename: string;
    loserCandidateName: string;
    confidence: "High" | "Medium" | "Low";
    rationale: string;
    totals: Record<string, number>;
    verdictStrength?: RecommendationStrength;
  };
  dimensions: {
    dimension: string;
    aScore: number;
    bScore: number;
    winner: "A" | "B";
    aEvidence: string;
    bEvidence: string;
    whyThisMatters: string;
    keyDifference: string;
    decisionImpact: string;
  }[];
  risks: {
    riskType: string;
    observedSignal: string;
    whyItMatters: string;
    riskLevel: "High" | "Medium" | "Low";
    recommendation: string;
    appliesTo: "loser" | "both";
    candidateFilename: string | null;
    candidateName: string | null;
    bullets: string[];
  }[];
  jdContext?:
    | { jdProvided: false }
    | {
        jdProvided: true;
        keywordCount: number;
        keywords: string[];
        candidates: {
          filename: string;
          candidateName: string;
          matchPercent: number;
          matched: string[];
          missing: string[];
        }[];
        defensibility: {
          whyWinnerWins: string[];
          whatWouldFlip: string[];
          verifyInInterview: string[];
        };
      };
};

// ─── Fix #1: Percentage calculation (consistent score-as-percentage) ─────────
function calculateConsistentPercentage(score: number, maxScore = 30): number {
  if (score == null || maxScore == null || maxScore === 0) return 0;
  return Math.round((score / maxScore) * 100);
}

function validateAndFixPercentage(candidate: RankedCandidate): RankedCandidate {
  if (!FEATURE_FLAGS.FIX_PERCENTAGE_BUG) return candidate;
  return candidate;
}

// ─── Color helpers ───────────────────────────────────────────────────────────

function scoreBarColor(score: number) {
  if (score >= 5) return "bg-emerald-500";
  if (score === 4) return "bg-teal-400";
  if (score === 3) return "bg-amber-400";
  if (score === 2) return "bg-orange-400";
  return "bg-red-500";
}

function scoreTextColor(score: number) {
  if (score >= 5) return "text-emerald-700 bg-emerald-50";
  if (score === 4) return "text-teal-700 bg-teal-50";
  if (score === 3) return "text-amber-700 bg-amber-50";
  if (score === 2) return "text-orange-700 bg-orange-50";
  return "text-red-700 bg-red-50";
}

function scoreLabel(score: number) {
  if (score >= 5) return "Strong";
  if (score === 4) return "Good";
  if (score === 3) return "Average";
  if (score === 2) return "Weak";
  return "Poor";
}

// Qualitative verdict for a candidate. Combines resume quality (total)
// AND job-description relevance so a polished resume for an unrelated role
// doesn't read as "Strong · Shortlist".
function candidateVerdict(params: {
  total: number;
  contextUsed: boolean;
  contextFitPercent: number;
}): { label: string; color: string; blurb: string } {
  const { total, contextUsed, contextFitPercent } = params;

  // JD-aware gate: if the recruiter provided a JD but this resume doesn't
  // overlap with it, no amount of resume polish makes this candidate fit.
  if (FEATURE_FLAGS.JD_AWARE_VERDICT && contextUsed && contextFitPercent < JD_RELEVANCE_FLOOR) {
    return {
      label: "Off-target",
      color: "text-red-700 bg-red-50 border-red-200",
      blurb: "Doesn't match this JD"
    };
  }

  // Lukewarm JD match: cap the verdict at "Fair" no matter how strong the
  // resume is in absolute terms.
  if (FEATURE_FLAGS.JD_AWARE_VERDICT && contextUsed && contextFitPercent < 40) {
    return {
      label: "Partial match",
      color: "text-amber-700 bg-amber-50 border-amber-200",
      blurb: "Weak JD alignment"
    };
  }

  // Thresholds calibrated against 6 dimensions × max 5 = 30 pts.
  // "Strong" requires 27+ (90%) — genuinely rare; "Good" requires 23+ (77%).
  if (total >= 27) return { label: "Strong", color: "text-emerald-700 bg-emerald-50 border-emerald-200", blurb: "Shortlist" };
  if (total >= 23) return { label: "Good", color: "text-teal-700 bg-teal-50 border-teal-200", blurb: "Interview" };
  if (total >= 18) return { label: "Fair", color: "text-amber-700 bg-amber-50 border-amber-200", blurb: "Borderline" };
  if (total >= 13) return { label: "Weak", color: "text-orange-700 bg-orange-50 border-orange-200", blurb: "Probably pass" };
  return { label: "Very weak", color: "text-red-700 bg-red-50 border-red-200", blurb: "Pass" };
}

function riskBadge(level: "High" | "Medium" | "Low") {
  if (level === "High") return "bg-red-100 text-red-800 border-red-200";
  if (level === "Medium") return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-emerald-100 text-emerald-800 border-emerald-200";
}

function contextFitColor(percent: number) {
  if (percent >= 70) return "text-emerald-700";
  if (percent >= 40) return "text-amber-700";
  return "text-red-700";
}

function formatCandidateName(filename: string) {
  const base = filename.replace(/\.(pdf|docx)$/i, "");
  const cleaned = base.replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : filename;
}

function rankBadge(rank: number) {
  if (rank === 1) return { label: "1st", bg: "from-amber-300 to-yellow-500", shadow: "shadow-amber-300/50" };
  if (rank === 2) return { label: "2nd", bg: "from-slate-200 to-slate-400", shadow: "shadow-slate-300/40" };
  if (rank === 3) return { label: "3rd", bg: "from-amber-200 to-orange-400", shadow: "shadow-orange-300/40" };
  return { label: `#${rank}`, bg: "from-slate-200 to-slate-300", shadow: "shadow-slate-200/30" };
}

function GlassPanel({
  children,
  className = ""
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={[
        "bg-white/70 backdrop-blur-xl border border-white/40 shadow-[0_20px_50px_rgba(0,0,0,0.05)] rounded-3xl",
        className
      ].join(" ")}
    >
      {children}
    </div>
  );
}

function CornerGlows() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute -top-36 -right-40 h-[620px] w-[620px] rounded-full bg-[#EFF6FF] blur-[110px]" />
      <div className="absolute -bottom-44 -left-44 h-[620px] w-[620px] rounded-full bg-[#F3E8FF] blur-[110px]" />
    </div>
  );
}

function ProgressRing({
  value,
  label,
  size = 92,
  variant = "auto"
}: {
  value: number;
  label: string;
  size?: number;
  /** auto: mint (high fit), rose (low), magnet (mid) */
  variant?: "auto" | "magnet" | "mint" | "rose";
}) {
  const uid = useId().replace(/:/g, "");
  const radius = Math.round(size * 0.36);
  const stroke = Math.max(8, Math.round(size * 0.11));
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, value));
  const dash = (clamped / 100) * circumference;
  const gap = circumference - dash;
  const innerR = Math.max(radius - stroke * 0.35, 1);
  const innerCirc = 2 * Math.PI * innerR;
  const innerDash = (clamped / 100) * innerCirc;
  const innerGap = innerCirc - innerDash;

  const resolved: "magnet" | "mint" | "rose" =
    variant === "auto"
      ? clamped >= 70
        ? "mint"
        : clamped < 40
          ? "rose"
          : "magnet"
      : variant;

  const gradId = `ringGrad-${uid}`;
  const glowId = `ringGlow-${uid}`;
  const tubeId = `ringTube-${uid}`;

  const stops =
    resolved === "mint"
      ? (
          <>
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="50%" stopColor="#2DD4BF" />
            <stop offset="100%" stopColor="#5EEAD4" />
          </>
        )
      : resolved === "rose"
        ? (
            <>
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="55%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#E11D48" />
            </>
          )
        : (
            <>
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="55%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#6366F1" />
            </>
          );

  return (
    <div className="relative grid place-items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            {stops}
          </linearGradient>
          <linearGradient id={tubeId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity={0.55} />
            <stop offset="40%" stopColor="white" stopOpacity={0} />
            <stop offset="100%" stopColor="black" stopOpacity={0.12} />
          </linearGradient>
          <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feColorMatrix
              in="blur"
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.35 0"
            />
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(15,23,42,0.08)"
          strokeWidth={stroke}
          fill="none"
        />
        {/* Gloss highlight (tube) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={innerR}
          stroke={`url(#${tubeId})`}
          strokeWidth={Math.max(2, stroke * 0.25)}
          strokeLinecap="round"
          strokeDasharray={`${innerDash} ${innerGap}`}
          strokeDashoffset={innerCirc * 0.25}
          fill="none"
          opacity={0.45}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${gap}`}
          strokeDashoffset={circumference * 0.25}
          fill="none"
          filter={`url(#${glowId})`}
          initial={{ strokeDasharray: `0 ${circumference}` }}
          animate={{ strokeDasharray: `${dash} ${gap}` }}
          transition={{ duration: 0.95, ease: [0.25, 0.46, 0.45, 0.94] }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-lg font-bold tracking-tight text-slate-900">{Math.round(clamped)}%</div>
        <div className="text-[11px] font-medium text-slate-500">{label}</div>
      </div>
    </div>
  );
}

/** Recommendation banner styling based on strength */
function strengthBanner(strength: string) {
  if (strength === "strong") return "border-emerald-400 bg-gradient-to-br from-emerald-50 to-green-50";
  if (strength === "moderate") return "border-amber-400 bg-gradient-to-br from-amber-50 to-yellow-50";
  if (strength === "weak") return "border-orange-400 bg-gradient-to-br from-orange-50 to-red-50";
  return "border-red-400 bg-gradient-to-br from-red-50 to-pink-50"; // none
}
function strengthIcon(strength: string) {
  if (strength === "strong") {
    return (
      <svg className="h-6 w-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    );
  }
  if (strength === "moderate") {
    return (
      <svg className="h-6 w-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    );
  }
  if (strength === "weak") {
    return (
      <svg className="h-6 w-6 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    );
  }
  return (
    <svg className="h-6 w-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

// ─── Close match insights (optional enhanced UI) ───────────────────────────────

function findLeader(
  candidates: RankedCandidate[],
  valueExtractor: (c: RankedCandidate) => number
): { name: string; value: number } | null {
  let leader: { name: string; value: number } | null = null;
  let maxValue = -Infinity;
  for (const c of candidates) {
    const value = valueExtractor(c);
    if (value > maxValue) {
      maxValue = value;
      leader = { name: c.filename, value };
    }
  }
  return maxValue > 0 ? leader : null;
}

function DifferentiationCard({
  icon,
  title,
  candidateName,
  value,
  explanation
}: {
  icon: string;
  title: string;
  candidateName: string;
  value: string;
  explanation: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-xl">{icon}</span>
        <strong className="text-sm text-slate-800">{title}</strong>
      </div>
      <div className="ml-7">
        <div className="mb-1 font-semibold text-indigo-600">{candidateName}</div>
        <div className="mb-1 text-sm text-slate-600">{value}</div>
        <div className="text-xs text-slate-500">{explanation}</div>
      </div>
    </div>
  );
}

function CloseMatchInsights({ candidates }: { candidates: RankedCandidate[] }) {
  const topCandidates = candidates.slice(0, 3);
  if (topCandidates.length === 0) return null;
  const scores = topCandidates.map((c) => c.total);
  const scoreRange = Math.max(...scores) - Math.min(...scores);
  if (scoreRange > 5) return null;
  const hasEnhancedData = topCandidates.every((c) => c.enhanced?.tieBreakers != null);
  if (!hasEnhancedData) return null;

  const leaders = {
    criticalSkills: findLeader(topCandidates, (c) =>
      c.enhanced?.tieBreakers?.criticalSkillMatchPercentage ?? 0
    ),
    experience: findLeader(topCandidates, (c) => c.enhanced?.tieBreakers?.experienceYears ?? 0),
    achievements: findLeader(topCandidates, (c) =>
      c.enhanced?.tieBreakers?.quantifiedAchievementsCount ?? 0
    )
  };

  return (
    <div
      className="mb-6 rounded-xl border border-blue-200 bg-blue-50/80 p-5 shadow-sm"
      style={{ borderColor: "#3b82f6", backgroundColor: "#f0f9ff" }}
    >
      <div className="mb-3 flex items-center gap-3">
        <span className="text-2xl">✨</span>
        <h3 className="m-0 text-lg font-bold text-blue-900">High-Quality Candidate Pool</h3>
      </div>
      <p className="mb-4 text-slate-600">
        Your top {topCandidates.length} candidates scored within {scoreRange} points of each other.
        Here&apos;s how they differentiate:
      </p>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {leaders.criticalSkills && (
          <DifferentiationCard
            icon="🎯"
            title="Best Critical Skill Match"
            candidateName={leaders.criticalSkills.name}
            value={`${leaders.criticalSkills.value}% match on must-have skills`}
            explanation="Strongest alignment with your top requirements"
          />
        )}
        {leaders.experience && leaders.experience.value > 0 && (
          <DifferentiationCard
            icon="⏱️"
            title="Most Experience"
            candidateName={leaders.experience.name}
            value={`${leaders.experience.value} years in relevant roles`}
            explanation="Deepest background in similar positions"
          />
        )}
        {leaders.achievements && leaders.achievements.value > 0 && (
          <DifferentiationCard
            icon="📊"
            title="Most Quantified Results"
            candidateName={leaders.achievements.name}
            value={`${leaders.achievements.value} measurable achievements`}
            explanation="Strongest track record of delivering results"
          />
        )}
      </div>
      <div className="rounded-lg bg-blue-100/80 p-3 text-sm" style={{ backgroundColor: "#dbeafe" }}>
        <strong>💡 Recommendation:</strong> All candidates are qualified. Focus interviews on culture
        fit and the specific areas where each candidate shows relative strength.
      </div>
    </div>
  );
}

function RankingConfidenceBadge({
  candidate,
  nextCandidate
}: {
  candidate: RankedCandidate;
  nextCandidate: RankedCandidate | undefined;
}) {
  if (!nextCandidate) return null;
  const scoreDiff = candidate.total - nextCandidate.total;
  const hasTieBreakers =
    candidate.enhanced?.tieBreakers != null && nextCandidate.enhanced?.tieBreakers != null;

  let label: string;
  let color: string;
  let bgClass: string;
  if (scoreDiff > 10) {
    label = "Clear leader";
    color = "#10b981";
    bgClass = "bg-emerald-100 text-emerald-800";
  } else if (scoreDiff > 5) {
    label = "Moderate advantage";
    color = "#f59e0b";
    bgClass = "bg-amber-100 text-amber-800";
  } else if (hasTieBreakers) {
    label = "Differentiated by specifics";
    color = "#f59e0b";
    bgClass = "bg-amber-100 text-amber-800";
  } else {
    label = "Very close match";
    color = "#ef4444";
    bgClass = "bg-red-100 text-red-800";
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${bgClass}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  );
}

// ─── Fix #2: Competitive pool banner (positive messaging) ───────────────────
function CompetitiveCandidatePoolBanner({ candidates, show = true }: { candidates: RankedCandidate[]; show?: boolean }) {
  if (!show || !FEATURE_FLAGS.SHOW_NEW_BANNER) return null;
  const topCandidates = candidates.slice(0, 3);
  if (topCandidates.length === 0) return null;
  const scores = topCandidates.map((c) => c.total);
  const scoreRange = Math.max(...scores) - Math.min(...scores);
  if (scoreRange > 3) return null;
  return (
    <div className="mb-5 rounded-xl border-2 border-blue-300 bg-blue-50/90 p-5 shadow-sm" style={{ borderColor: "#3b82f6", backgroundColor: "#f0f9ff" }}>
      <div className="flex items-start gap-4">
        <div className="text-3xl shrink-0 leading-none">🎯</div>
        <div className="flex-1">
          <h3 className="mt-0 mb-2 text-lg font-semibold text-blue-900">Competitive Candidate Pool Detected</h3>
          <p className="mb-3 text-sm text-slate-600 leading-relaxed">
            Your top {topCandidates.length} candidates scored within {scoreRange} {scoreRange === 1 ? "point" : "points"} of each other
            ({scores.join(", ")} out of 30). When candidates are this close, we analyze additional factors to help you differentiate.
          </p>
          <div className="flex items-center gap-2 rounded-lg bg-blue-100 p-3 text-sm text-blue-900" style={{ backgroundColor: "#dbeafe" }}>
            <span className="text-lg">💡</span>
            <div><strong>All candidates are qualified.</strong> Review the detailed differentiation factors below to make your decision.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Fix #3: Specific differentiation badge ────────────────────────────────
type LeadingStrength = { type: string; value: number; label: string; icon: string; format: (v: number) => string };

function getLeadingStrength(candidate: RankedCandidate, allCandidates: RankedCandidate[]): LeadingStrength | null {
  try {
    const tb = candidate.enhanced?.tieBreakers;
    if (!tb) return null;
    const strengths: Record<string, { value: number; label: string; icon: string; format: (v: number) => string }> = {
      experience: { value: tb.experienceYears ?? 0, label: "Most Experience", icon: "⏱️", format: (v) => `${v} years` },
      achievements: { value: tb.quantifiedAchievementsCount ?? 0, label: "Most Results", icon: "📊", format: (v) => `${v} achievements` },
      criticalSkills: { value: tb.criticalSkillMatchPercentage ?? 0, label: "Best Skill Match", icon: "🎯", format: (v) => `${v}% match` },
      education: { value: tb.educationLevel ?? 0, label: "Highest Education", icon: "🎓", format: (v) => (v >= 4 ? "Advanced degree" : "Strong education") }
    };
    const keyMap = { criticalSkills: "criticalSkillMatchPercentage", achievements: "quantifiedAchievementsCount", experience: "experienceYears", education: "educationLevel" } as const;
    let leading: LeadingStrength | null = null;
    let maxAdvantage = 0;
    for (const key of Object.keys(strengths)) {
      const candidateValue = strengths[key].value;
      if (candidateValue === 0) continue;
      const prop = keyMap[key as keyof typeof keyMap];
      const isLeader = allCandidates.every((other) => {
        if (other.filename === candidate.filename) return true;
        const otherValue = (other.enhanced?.tieBreakers as Record<string, number | null | undefined>)?.[prop] ?? 0;
        return candidateValue >= (typeof otherValue === "number" ? otherValue : 0);
      });
      if (isLeader && candidateValue > maxAdvantage) {
        maxAdvantage = candidateValue;
        const s = strengths[key];
        leading = { type: key, value: candidateValue, label: s.label, icon: s.icon, format: s.format };
      }
    }
    return leading;
  } catch {
    return null;
  }
}

function SpecificDifferentiationBadge({ candidate, allCandidates }: { candidate: RankedCandidate; allCandidates: RankedCandidate[] }) {
  if (!FEATURE_FLAGS.SHOW_SPECIFIC_BADGES) return null;
  const strength = getLeadingStrength(candidate, allCandidates);
  if (!strength) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        ⚡ Differentiated by specifics
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-medium text-blue-900">
      <span>{strength.icon}</span>
      <span>{strength.label}: {strength.format(strength.value)}</span>
    </span>
  );
}

// ─── Fix #4: Visual confidence indicator between candidates ──────────────────
function RankingConfidenceIndicator({ currentCandidate, nextCandidate, colSpan = 7 }: { currentCandidate: RankedCandidate; nextCandidate: RankedCandidate | undefined; colSpan?: number }) {
  if (!nextCandidate || !FEATURE_FLAGS.SHOW_CONFIDENCE_INDICATORS) return null;
  const scoreDiff = currentCandidate.total - nextCandidate.total;
  let dots: string; let label: string; let color: string;
  if (scoreDiff >= 5) { dots = "•••"; label = "Clear leader"; color = "#10b981"; }
  else if (scoreDiff >= 2) { dots = "••"; label = "Moderate edge"; color = "#f59e0b"; }
  else { dots = "•"; label = "Very close"; color = "#ef4444"; }
  return (
    <tr className="bg-slate-50/50">
      <td colSpan={colSpan} className="px-4 py-2 align-middle">
        <div className="flex items-center justify-center gap-2 py-1">
          <div className="h-px w-10 bg-slate-200" />
          <div className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium`} style={{ backgroundColor: `${color}15`, borderColor: `${color}40` }}>
            <span className="font-bold tracking-wider" style={{ color }}>{dots}</span>
            <span style={{ color }}>{label}</span>
            <span className="text-slate-500">({scoreDiff} {scoreDiff === 1 ? "pt" : "pts"} gap)</span>
          </div>
          <div className="h-px w-10 bg-slate-200" />
        </div>
      </td>
    </tr>
  );
}

// ─── Fix #5: How We Rank (collapsible) ──────────────────────────────────────
function HowWeRankExplanation({ initiallyExpanded = false }: { initiallyExpanded?: boolean }) {
  const [isExpanded, setIsExpanded] = useState(initiallyExpanded);
  if (!FEATURE_FLAGS.SHOW_HOW_WE_RANK) return null;
  return (
    <div className="mb-5 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
      <button
        type="button"
        onClick={() => setIsExpanded((e) => !e)}
        className="flex w-full items-center justify-between border-0 bg-transparent px-5 py-4 text-left text-sm font-semibold text-slate-600 cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <span className="text-lg">ℹ️</span>
          <span>How We Rank Candidates</span>
        </div>
        <span className={`text-lg transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}>▼</span>
      </button>
      {isExpanded && (
        <div className="border-t border-slate-200 px-5 pb-5 pt-4 text-sm leading-relaxed text-slate-600">
          <div className="mb-4">
            <strong className="mb-2 block text-slate-800">Primary Score (out of 30 points):</strong>
            <p className="mb-2 mt-0">Based on how well the resume matches your job description across 6 key dimensions:</p>
            <ul className="ml-5 list-disc pl-0">
              <li>Role Fit (5 points)</li>
              <li>Scope & Seniority (5 points)</li>
              <li>Evidence & Metrics (5 points)</li>
              <li>Ownership & Leadership (5 points)</li>
              <li>Clarity & Structure (5 points)</li>
              <li>Risk Signals (5 points)</li>
            </ul>
          </div>
          <div className="mb-4">
            <strong className="mb-2 block text-slate-800">Tie-Breaking Factors (when scores are within 3 points):</strong>
            <ol className="ml-5 list-decimal pl-0">
              <li>Critical skill match percentage (must-have requirements)</li>
              <li>Years of relevant experience</li>
              <li>Number of quantified achievements</li>
              <li>Education level alignment</li>
              <li>Career progression indicators</li>
            </ol>
          </div>
          <div className="rounded-md bg-sky-100 p-3 text-sky-900">
            <strong className="mb-1 block">💡 Pro Tip:</strong>
            <p className="mt-0 text-[13px]">The more specific your job description, the more accurate our rankings. Include &quot;must-have&quot; and &quot;nice-to-have&quot; skills for best results.</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Results loading skeleton ────────────────────────────────────────────────

function SkeletonBox({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-slate-200 ${className}`} />;
}

function AIAnalysisLoader({ count = 3 }: { count?: number }) {
  const stages = [
    { icon: "📄", label: "Reading resumes", detail: `Parsing ${count} candidate${count === 1 ? "" : "s"}…` },
    { icon: "🔍", label: "Extracting evidence", detail: "Finding quantified achievements, ownership signals, and scope claims" },
    { icon: "🎯", label: "Matching against role", detail: "Semantic comparison with job requirements — beyond keywords" },
    { icon: "⚖️", label: "Scoring dimensions", detail: "Role Fit · Scope · Evidence · Ownership · Clarity · Risk" },
    { icon: "🏆", label: "Ranking candidates", detail: "Identifying frontrunners and differentiators" },
    { icon: "💬", label: "Generating interview kit", detail: "Targeted questions for each candidate's weakest areas" }
  ];

  const [stage, setStage] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    // Advance stages every ~1.5s, then loop on the last one until results arrive
    const stageTimer = setInterval(() => {
      setStage((s) => (s < stages.length - 1 ? s + 1 : s));
    }, 1500);
    const elapsedTimer = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => { clearInterval(stageTimer); clearInterval(elapsedTimer); };
  }, []);

  const current = stages[stage];
  const isFinishing = stage === stages.length - 1 && elapsed > 8;

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-indigo-200/60 bg-gradient-to-br from-white via-indigo-50/40 to-purple-50/30 p-8 shadow-soft"
      role="status"
      aria-label="Analyzing candidates with AI"
    >
      {/* Animated background glow */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-indigo-300/20 blur-[80px] animate-pulse" aria-hidden />
      <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-purple-300/20 blur-[80px] animate-pulse" aria-hidden style={{ animationDelay: "0.7s" }} />

      <div className="relative">
        {/* Header */}
        <div className="mb-6 flex items-center gap-3">
          <div className="relative">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/40">
              <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
              </svg>
            </div>
            <div className="absolute -inset-1 rounded-2xl bg-gradient-to-br from-indigo-400 to-purple-500 opacity-40 blur animate-pulse" aria-hidden />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">AI Analysis in progress</div>
            <div className="text-lg font-bold text-slate-900">
              {isFinishing ? "Almost there…" : "Analyzing your candidates"}
            </div>
          </div>
        </div>

        {/* Current stage — large, animated */}
        <div className="mb-6 rounded-xl border border-indigo-100 bg-white/70 p-5 backdrop-blur-sm">
          <motion.div
            key={stage}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex items-start gap-4"
          >
            <div className="text-3xl" aria-hidden>{current.icon}</div>
            <div className="flex-1">
              <div className="text-base font-bold text-slate-900">{current.label}</div>
              <div className="mt-1 text-sm text-slate-600">{current.detail}</div>
            </div>
            <div className="flex h-6 w-6 items-center justify-center">
              <div className="h-2.5 w-2.5 animate-ping rounded-full bg-indigo-500" />
              <div className="absolute h-2.5 w-2.5 rounded-full bg-indigo-500" />
            </div>
          </motion.div>
        </div>

        {/* Stage progress dots */}
        <div className="mb-4 flex items-center justify-between gap-1">
          {stages.map((s, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${
                i < stage ? "bg-emerald-400" : i === stage ? "bg-indigo-500" : "bg-slate-200"
              }`}
            />
          ))}
        </div>

        {/* Footer line */}
        <div className="flex items-center justify-between text-xs">
          <div className="text-slate-500">
            Step {Math.min(stage + 1, stages.length)} of {stages.length} · {elapsed}s elapsed
          </div>
          <div className="font-semibold text-indigo-600">
            {isFinishing ? "Finalizing results…" : `~${Math.max(2, 12 - elapsed)}s remaining`}
          </div>
        </div>
      </div>
    </div>
  );
}

// Kept as an alias so existing callsites compile; new visual is the AI loader.
function ResultsSkeleton({ count = 3 }: { count?: number }) {
  return <AIAnalysisLoader count={count} />;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function ComparePage() {
  const params = useParams();
  const sessionId = (params?.sessionId as string) ?? "";
  const [data, setData] = useState<ComparisonResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const lens = "hiring";
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [hiringUi, setHiringUi] = useState<HiringUiResponse | null>(null);
  const [rankUi, setRankUi] = useState<RankResponse | null>(null);
  const [hiringView, setHiringView] = useState<"dashboard" | "attributes">("dashboard");
  const [jobDescription, setJobDescription] = useState<string>("");
  const [isEditingContext, setIsEditingContext] = useState(false);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [spotlightCandidateId, setSpotlightCandidateId] = useState<string | null>(null);
  const spotlightClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processTriggeredRef = useRef(false);

  const goToCandidateSection = useCallback((candidateId: string, section: "report" | "interview") => {
    setSelectedDocIds([candidateId]);
    setSpotlightCandidateId(candidateId);
    if (spotlightClearRef.current) clearTimeout(spotlightClearRef.current);
    spotlightClearRef.current = setTimeout(() => setSpotlightCandidateId(null), 6000);

    const domId = section === "report" ? `candidate-report-${candidateId}` : `candidate-interview-${candidateId}`;
    requestAnimationFrame(() => {
      document.getElementById(domId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (spotlightClearRef.current) clearTimeout(spotlightClearRef.current);
    };
  }, []);

  useEffect(() => { setHiringView("dashboard"); }, []);

  // If user lands on compare with PENDING (e.g. shared link), kick off extraction once so polling can eventually see COMPLETED
  useEffect(() => {
    if (!sessionId || !data || data.status !== "PENDING" || data.documents.length < 2 || processTriggeredRef.current) return;
    processTriggeredRef.current = true;
    fetch(`/api/sessions/${sessionId}/process`, { method: "POST" }).catch(() => {});
  }, [sessionId, data?.status, data?.documents?.length]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(`jdText:${sessionId}`);
      if (stored != null && stored.trim().length > 0) {
        setJobDescription(stored);
        setDebouncedJd(stored.trim());
        setIsEditingContext(false);
      }
    } catch { /* ignore */ }
  }, [sessionId]);

  useEffect(() => {
    try {
      const key = `jdText:${sessionId}`;
      if (jobDescription.trim().length === 0) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, jobDescription);
    } catch { /* ignore */ }
  }, [jobDescription, sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    let timeout: NodeJS.Timeout;
    async function poll() {
      try {
        const response = await fetch(`/api/sessions/${sessionId}/compare`, { cache: "no-store" });
        if (response.status === 401) { window.location.href = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload"; return; }
        if (!response.ok) { const body = await response.json(); throw new Error(body.error || "Failed to load."); }
        const payload = (await response.json()) as ComparisonResponse;
        if (!active) return;
        setData((prev) => {
          if (prev?.status === payload.status && prev?.documents?.length === payload.documents?.length) return prev;
          // Track comparison when it completes for the first time
          if (prev?.status !== "COMPLETED" && payload.status === "COMPLETED" && payload.documents?.length) {
            trackComparison(sessionId, payload.documents.length, jobDescription.trim().length > 0);
          }
          return payload;
        });
        setError(null);
        if (payload.status !== "COMPLETED") timeout = setTimeout(poll, 3000);
      } catch (err) { if (active) setError(err instanceof Error ? err.message : "Unexpected error."); }
    }
    poll();
    return () => { active = false; if (timeout) clearTimeout(timeout); };
  }, [sessionId, retryCount]);

  const [debouncedJd, setDebouncedJd] = useState("");
  const [jdSettleDone, setJdSettleDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedJd(jobDescription.trim()), 100);
    return () => clearTimeout(t);
  }, [jobDescription]);

  useEffect(() => {
    const t = setTimeout(() => setJdSettleDone(true), 150);
    return () => clearTimeout(t);
  }, []);

  // Single effect: load hiring-ui (and rank for 3+ docs) in parallel, then batch state update to avoid multiple refreshes
  useEffect(() => {
    if (!sessionId || data?.status !== "COMPLETED" || !data?.documents || data.documents.length < 2 || !jdSettleDone) {
      if (data?.status !== "COMPLETED" || !data?.documents) {
        setHiringUi(null);
        setRankUi(null);
      }
      return;
    }
    let active = true;
    const jd = debouncedJd;
    const isMultiDoc = data.documents.length > 2;

    (async () => {
      try {
        if (isMultiDoc) {
          const [hiringRes, rankRes] = await Promise.all([
            jd.length > 0
              ? fetch(`/api/sessions/${sessionId}/hiring-ui?lens=hiring`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jdText: jd }) })
              : fetch(`/api/sessions/${sessionId}/hiring-ui?lens=hiring`, { cache: "no-store" }),
            jd.length > 0
              ? fetch(`/api/sessions/${sessionId}/rank?lens=${lens}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contextText: jd }) })
              : fetch(`/api/sessions/${sessionId}/rank?lens=${lens}`, { cache: "no-store" })
          ]);
          if (!active) return;
          if (hiringRes.status === 401 || rankRes.status === 401) {
            window.location.href = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload";
            return;
          }
          const [hiringPayload, rankPayload] = await Promise.all([
            hiringRes.ok ? (hiringRes.json() as Promise<HiringUiResponse>) : null,
            rankRes.ok ? (rankRes.json() as Promise<RankResponse>) : null
          ]);
          if (!active) return;
          setHiringUi(hiringPayload ?? null);
          setRankUi(rankPayload ?? null);
          if (rankPayload?.ranked?.length) {
            const ranked = rankPayload.ranked;
            setSelectedDocIds((prev) => prev.length === 2 ? prev : ranked.slice(0, 2).map((d) => d.id));
          }
        } else {
          const response = jd.length > 0
            ? await fetch(`/api/sessions/${sessionId}/hiring-ui?lens=hiring`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jdText: jd }) })
            : await fetch(`/api/sessions/${sessionId}/hiring-ui?lens=hiring`, { cache: "no-store" });
          if (!active) return;
          if (response.status === 401) {
            window.location.href = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload";
            return;
          }
          setHiringUi(response.ok ? ((await response.json()) as HiringUiResponse) : null);
          setRankUi(null);
        }
      } catch {
        if (active) {
          setHiringUi(null);
          setRankUi(null);
        }
      }
    })();
    return () => { active = false; };
  }, [sessionId, debouncedJd, data?.status, data?.documents?.length, jdSettleDone, lens]);

  async function handleExportExcel() {
    setExportError(null); setIsExporting(true);
    try {
      const q = [`lens=${lens}`];
      if (data?.documents && data.documents.length > 2 && selectedDocIds.length === 2) q.push(`docIds=${encodeURIComponent(selectedDocIds.join(","))}`);
      const url = `/api/sessions/${sessionId}/export-xlsx?${q.join("&")}`;
      const jd = jobDescription.trim();
      const response = jd.length > 0
        ? await fetch(url, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jdText: jd }) })
        : await fetch(url, { cache: "no-store" });
      if (response.status === 401) { window.location.href = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" ? "/login" : "/upload"; return; }
      if (!response.ok) {
        const j = (await response.json().catch(() => null)) as { error?: string } | null;
        setExportError(j?.error || `Export failed (HTTP ${response.status}).`); return;
      }
      const blob = await response.blob();
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = `resume-comparison-${sessionId}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
      
      // Track export event
      trackExport(sessionId, "xlsx");
    } catch (err) { setExportError(err instanceof Error ? err.message : "Export failed."); }
    finally { setIsExporting(false); }
  }

  const evidenceSnippet = (value: string) => {
    const cleaned = value.replace(/^\s*-\s*/gm, "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2).join(" \u2022 ");
    return cleaned.length > 0 ? cleaned : "No concrete evidence found in resume.";
  };

  const asBullets = (text: string) => {
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.replace(/^[-\u2022]\s*/, ""));
    return lines.length > 1 ? lines : null;
  };

  const hasJd = jobDescription.trim().split(/\s+/).filter((w) => w.length >= 2).length >= 2;

  type JdStatus = "none" | "limited" | "adequate";
  function getJdStatus(text: string): JdStatus {
    const t = text.trim();
    if (t.length === 0) return "none";
    const sentences = t.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
    if (sentences.length < 2) return "limited";
    return "adequate";
  }
  const jdStatus = getJdStatus(jobDescription);

  return (
    <div className="relative">
      <CornerGlows />
      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 px-6 py-10">
        {/* Header */}
        <GlassPanel className="p-6 sm:p-8">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600/80">
            Resume Comparison Engine
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Resume Comparison Results
          </h1>
          <p className="mt-2 text-sm font-medium text-slate-600">
            Immersive candidate analysis for smarter hiring.
          </p>
        </GlassPanel>

        {/* Premium dashboard (multi-candidate) */}
        {rankUi && data?.documents && data.documents.length > 2 && data.status === "COMPLETED" ? (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Ranking sidebar */}
            <div className="lg:col-span-3">
              <GlassPanel className="p-6">
                <div className="text-sm font-bold tracking-tight text-slate-900">Ranking</div>
                <div className="mt-6 space-y-5">
                  {rankUi.ranked.slice(0, 3).map((c) => {
                    const badge = rankBadge(c.rank);
                    return (
                      <div key={c.id} className="flex items-center gap-4">
                        <div
                          className={[
                            "grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br shadow-lg",
                            badge.bg,
                            badge.shadow
                          ].join(" ")}
                        >
                          <div className="text-sm font-bold text-white">{badge.label}</div>
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {formatCandidateName(c.filename)}
                          </div>
                          {!FEATURE_FLAGS.HIDE_RAW_TOTAL && (
                            <div className="mt-0.5 text-xs font-medium text-slate-600">
                              Score {c.total} / 30
                            </div>
                          )}
                          {FEATURE_FLAGS.HIDE_RAW_TOTAL && (() => {
                            const v = candidateVerdict({
                              total: c.total,
                              contextUsed: rankUi.contextUsed,
                              contextFitPercent: c.contextFitPercent
                            });
                            return (
                              <div className={`mt-0.5 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${v.color}`}>
                                {v.label}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </GlassPanel>
            </div>

            {/* Candidate cards */}
            <div className="lg:col-span-9">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {rankUi.ranked.slice(0, 5).map((c) => {
                  const badge = rankBadge(c.rank);
                  return (
                    <motion.div
                      key={c.id}
                      whileHover={{ y: -8, scale: 1.02 }}
                      transition={{ type: "spring", stiffness: 380, damping: 28 }}
                    >
                      <GlassPanel className="relative overflow-hidden p-6">
                        <div
                          className="pointer-events-none absolute -right-28 -top-28 h-56 w-56 rounded-full bg-indigo-200/50 blur-[60px]"
                          aria-hidden
                        />

                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="truncate text-base font-bold tracking-tight text-slate-900">
                              {formatCandidateName(c.filename)}
                            </div>
                            <div className="mt-1 truncate text-xs font-medium text-slate-600">
                              {c.filename}
                            </div>
                          </div>
                          <div
                            className={[
                              "grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br shadow-lg",
                              badge.bg,
                              badge.shadow
                            ].join(" ")}
                            title={`Rank ${c.rank}`}
                          >
                            <span className="text-xs font-bold text-white">{badge.label}</span>
                          </div>
                        </div>

                        <div className="mt-5 flex items-center justify-between gap-4">
                          <ProgressRing value={c.contextFitPercent || 0} label="JD Fit" variant="auto" />
                          <div className="flex-1">
                            {(() => {
                              const v = candidateVerdict({
                                total: c.total,
                                contextUsed: rankUi.contextUsed,
                                contextFitPercent: c.contextFitPercent
                              });
                              return (
                                <div className="flex items-center justify-between">
                                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                    {FEATURE_FLAGS.HIDE_RAW_TOTAL ? "Verdict" : "Total"}
                                  </div>
                                  {FEATURE_FLAGS.HIDE_RAW_TOTAL ? (
                                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${v.color}`}>
                                      {v.label}
                                    </span>
                                  ) : (
                                    <div className="text-sm font-bold text-slate-900">{c.total}/30</div>
                                  )}
                                </div>
                              );
                            })()}
                            {!FEATURE_FLAGS.HIDE_RAW_TOTAL && (
                              <div className="mt-2 h-2 w-full rounded-full bg-slate-900/[0.06]">
                                <div
                                  className="h-2 rounded-full bg-gradient-to-r from-blue-500 to-indigo-600"
                                  style={{ width: `${Math.min(100, Math.max(0, calculateConsistentPercentage(c.total, 30)))}%` }}
                                />
                              </div>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2 text-xs">
                              <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700" title="Structure & clarity of the resume">
                                Structure {c.clarity}/5
                              </span>
                              <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700" title="Risk hygiene — higher is safer">
                                Safety {c.riskHygiene}/5
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-5 grid gap-4 sm:grid-cols-2">
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Matches
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {(c.matchedKeywords?.slice(0, 3) ?? []).map((k) => (
                                <span
                                  key={k}
                                  className="rounded-full border border-emerald-200/60 bg-emerald-50/70 px-2.5 py-1 text-xs font-semibold text-emerald-800 backdrop-blur-sm"
                                >
                                  {k}
                                </span>
                              ))}
                              {(!c.matchedKeywords || c.matchedKeywords.length === 0) && (
                                <span className="rounded-full border border-slate-200/60 bg-white/60 px-2.5 py-1 text-xs font-semibold text-slate-600 backdrop-blur-sm">
                                  —
                                </span>
                              )}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Gaps
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {(c.missingKeywords?.slice(0, 2) ?? []).map((k) => (
                                <span
                                  key={k}
                                  className="rounded-full border border-rose-200/60 bg-rose-50/70 px-2.5 py-1 text-xs font-semibold text-rose-800 backdrop-blur-sm"
                                >
                                  {k}
                                </span>
                              ))}
                              {(!c.missingKeywords || c.missingKeywords.length === 0) && (
                                <span className="rounded-full border border-slate-200/60 bg-white/60 px-2.5 py-1 text-xs font-semibold text-slate-600 backdrop-blur-sm">
                                  —
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="mt-6 grid gap-2">
                          <button
                            type="button"
                            className="inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-b from-blue-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_18px_45px_-18px_rgba(37,99,235,0.55)]"
                            onClick={() => goToCandidateSection(c.id, "report")}
                          >
                            View Detailed Report
                          </button>
                          <button
                            type="button"
                            className="inline-flex w-full items-center justify-center rounded-xl border border-white/40 bg-white/60 px-4 py-2.5 text-sm font-semibold text-slate-900 backdrop-blur-xl"
                            onClick={() => goToCandidateSection(c.id, "interview")}
                          >
                            Interview Prep
                          </button>
                        </div>
                      </GlassPanel>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

      {/* Job description status: none or limited */}
      {(jdStatus === "none" || jdStatus === "limited") && (
        <div className={`animate-fade-in rounded-xl border-2 p-5 shadow-soft ${jdStatus === "none" ? "border-blue-300 bg-gradient-to-br from-blue-50 to-indigo-50" : "border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50"}`}>
          <div className="flex items-start gap-4">
            <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg ${jdStatus === "none" ? "bg-blue-100" : "bg-amber-100"}`}>
              <svg className={jdStatus === "none" ? "h-6 w-6 text-blue-600" : "h-6 w-6 text-amber-600"} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="flex-1">
              <div className={`font-bold ${jdStatus === "none" ? "text-blue-900" : "text-amber-900"}`}>
                {jdStatus === "none" ? "No job description provided" : "Limited job description provided"}
              </div>
              <div className={`mt-1 text-sm ${jdStatus === "none" ? "text-blue-800" : "text-amber-800"}`}>
                {jdStatus === "none"
                  ? "Results are based on resume quality only (structure, metrics, ownership) — not role fit. Add a job description below for keyword matching and role-fit insights."
                  : "You’ve added some context, but more detail will improve results. Add at least two sentences with required skills, responsibilities, or must-haves for better keyword matching and role-fit analysis."}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Job Description Context */}
      <div className="animate-fade-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100">
              <svg className="h-5 w-5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Job Description</div>
              <div className="mt-0.5 text-xs text-slate-600">
                {jobDescription.trim().length > 0 
                  ? `${jobDescription.trim().length} characters • Click Edit to modify` 
                  : "Add for keyword-aligned fit scores"}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button 
              type="button" 
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50" 
              onClick={() => setIsEditingContext((v) => !v)}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
              {isEditingContext ? "Done" : "Edit"}
            </button>
            {jobDescription.trim().length > 0 && (
              <button 
                type="button" 
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-red-50 hover:border-red-300 hover:text-red-700" 
                onClick={() => setJobDescription("")}
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Clear
              </button>
            )}
          </div>
        </div>
        {!isEditingContext ? (
          <div className="px-5 py-4">
            <p className="text-sm text-slate-700">
              {jobDescription.trim().length > 0 ? (
                <span>{jobDescription.trim().slice(0, 280)}{jobDescription.trim().length > 280 ? "..." : ""}</span>
              ) : (
                <span className="italic text-slate-500">No job description provided yet. Click Edit to add one.</span>
              )}
            </p>
          </div>
        ) : (
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-4">
            <textarea 
              className="w-full resize-y rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 hover:border-indigo-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" 
              rows={6} 
              value={jobDescription} 
              placeholder="Paste the full job description here (requirements, skills, responsibilities). Minimum 3 words for analysis." 
              onChange={(e) => setJobDescription(e.target.value)} 
            />
            <div className="mt-3 flex items-start gap-2 text-xs text-slate-600">
              <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>The more detailed your JD, the better the keyword matching and interview questions will be.</span>
            </div>
          </div>
        )}
      </div>

      {/* JD Fit Snapshot */}
      {hiringUi?.jdContext && hiringUi.jdContext.jdProvided ? (
        <div className="rounded border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-sm font-semibold text-slate-900">JD fit snapshot</div>
          <div className="mt-1 text-xs text-slate-500">Based on keyword alignment from pasted JD (top {hiringUi.jdContext.keywordCount} terms).</div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {hiringUi.jdContext.candidates.slice(0, 2).map((c) => (
              <div key={c.filename} className="rounded border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{c.candidateName}</div>
                    <div className="mt-1 text-xs text-slate-500">{c.filename}</div>
                  </div>
                  <div className={`text-sm font-semibold ${contextFitColor(c.matchPercent)}`}>{c.matchPercent}% fit</div>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-slate-100">
                  <div className={`h-2 rounded-full ${c.matchPercent >= 70 ? "bg-emerald-500" : c.matchPercent >= 40 ? "bg-amber-400" : "bg-red-400"}`} style={{ width: `${Math.min(100, Math.max(0, c.matchPercent))}%` }} />
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-emerald-600">Matches</div>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {(c.matched.length > 0 ? c.matched : ["No strong matches surfaced."]).map((k) => <li key={k}>{k}</li>)}
                    </ul>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-red-600">Gaps</div>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {(c.missing.length > 0 ? c.missing : ["No major gaps detected."]).map((k) => <li key={k}>{k}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Why the winner wins</div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{hiringUi.jdContext.defensibility.whyWinnerWins.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
            <div className="rounded border border-amber-200 bg-amber-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-700">What would flip it</div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{hiringUi.jdContext.defensibility.whatWouldFlip.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
            <div className="rounded border border-blue-200 bg-blue-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">Verify in interview</div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{hiringUi.jdContext.defensibility.verifyInInterview.map((q) => <li key={q}>{q}</li>)}</ul>
            </div>
          </div>
        </div>
      ) : null}

      {exportError && <div className="rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{exportError}</div>}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div><div className="font-semibold">Data issue.</div><div>{error}</div></div>
          <button type="button" className="rounded border border-amber-300 bg-white px-3 py-1 text-sm font-medium text-amber-900 hover:bg-amber-100" onClick={() => setRetryCount((c) => c + 1)}>Retry</button>
        </div>
      )}

      {!sessionId ? (
        <div className="rounded border border-slate-200 bg-white p-6 text-sm text-slate-600">Invalid session. Please go back to the upload page.</div>
      ) : !data ? (
        <div className="flex flex-col gap-6 animate-pulse" role="status" aria-label="Loading comparison">
          <div className="rounded-xl border border-white/10 bg-white/5 p-5">
            <div className="flex gap-4">
              <div className="h-10 w-10 shrink-0 rounded-lg bg-white/10" />
              <div className="flex-1 space-y-2">
                <div className="h-5 w-3/4 rounded bg-white/10" />
                <div className="h-4 w-full max-w-md rounded bg-white/5" />
              </div>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <div className="mb-4 flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-white/10" />
              <div className="h-5 w-40 rounded bg-white/10" />
            </div>
            <div className="h-4 w-full rounded bg-white/5 mb-2" />
            <div className="h-4 w-2/3 max-w-lg rounded bg-white/5" />
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <div className="space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-white/5" />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-6">

          {/* ─── Multi-doc ranking (3+ resumes) ─── */}
          {data.documents.length > 2 && data.status !== "COMPLETED" ? (
            <div className="animate-fade-in">
              <DocumentAnalyzer
                title="Analyzing resumes"
                subtitle="Usually 15–30 seconds. Ranking and recommendation will appear when complete."
              />
            </div>
          ) : data.documents.length > 2 && data.status === "COMPLETED" && !rankUi ? (
            <ResultsSkeleton count={data.documents.length} />
          ) : rankUi && data.documents.length > 2 ? (
            <div className="animate-fade-in rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
              <HowWeRankExplanation initiallyExpanded={false} />

              {(() => {
                const top3 = rankUi.ranked.slice(0, 3);
                const scores = top3.map((c) => c.total);
                const range = scores.length ? Math.max(...scores) - Math.min(...scores) : 99;
                const showNewBanner = FEATURE_FLAGS.SHOW_NEW_BANNER && range <= 3 && rankUi.recommendation.strength === "weak";
                if (showNewBanner) {
                  return <CompetitiveCandidatePoolBanner candidates={rankUi.ranked} show />;
                }
                return (
                  <div className={`rounded-xl border-2 p-5 mb-6 shadow-soft ${strengthBanner(rankUi.recommendation.strength)}`}>
                    <div className="flex items-start gap-4">
                      <div className="flex-shrink-0">{strengthIcon(rankUi.recommendation.strength)}</div>
                      <div className="flex-1">
                        <h3 className="text-lg font-bold text-slate-900">{rankUi.recommendation.headline}</h3>
                        <p className="mt-2 text-sm text-slate-700 leading-relaxed">{rankUi.recommendation.subtext}</p>
                        {rankUi.recommendation.strength !== "none" && rankUi.ranked[0] && (
                          <div className="mt-4 flex items-center gap-2 rounded-lg bg-white/60 px-3 py-2 backdrop-blur-sm">
                            <svg className="h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                            <span className="text-sm font-medium text-slate-700">
                              {rankUi.recommendation.strength === "strong" ? "Top candidate: " : "Leading by structure: "}
                              <span className="font-bold text-slate-900">{rankUi.ranked[0].filename}</span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <CloseMatchInsights candidates={rankUi.ranked} />

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100">
                    <span className="text-lg">📊</span>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {rankUi.documentCount} Candidates Analyzed
                    </p>
                    <p className="text-xs text-slate-600">
                      {rankUi.contextUsed
                        ? jdStatus === "limited"
                          ? "Limited job description provided. JD keywords used for fit; add more detail for better matching."
                          : `JD Keywords: ${rankUi.contextKeywords.slice(0, 4).join(", ")}${rankUi.contextKeywords.length > 4 ? "..." : ""}`
                        : "No job description provided. Results based on resume quality only."}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                    <tr className="border-b border-slate-200">
                      <th className="px-4 py-3 font-bold text-slate-700">Rank</th>
                      <th className="px-4 py-3 font-bold text-slate-700">Candidate</th>
                      <th className="px-4 py-3 font-bold text-slate-700">{FEATURE_FLAGS.HIDE_RAW_TOTAL ? "Verdict" : "Total"}</th>
                      {rankUi.contextUsed && <th className="px-4 py-3 font-bold text-slate-700">JD Fit</th>}
                      <th className="px-4 py-3 font-bold text-slate-700">Dimensions</th>
                      <th className="px-4 py-3 font-bold text-slate-700">Risks & Interview</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const validatedCandidates = rankUi.ranked.map(validateAndFixPercentage);
                      const colCount = 4 + (rankUi.contextUsed ? 1 : 0) + 2;
                      return validatedCandidates.flatMap((doc, idx) => {
                        const nextDoc = validatedCandidates[idx + 1];
                        return [
                          <tr
                            key={doc.id}
                            id={`candidate-report-${doc.id}`}
                            className={[
                              "border-b border-slate-100 align-top transition-colors hover:bg-slate-50 scroll-mt-28",
                              idx === 0 ? "bg-indigo-50/30" : "",
                              spotlightCandidateId === doc.id ? "bg-indigo-100/70 ring-2 ring-inset ring-indigo-400/60" : ""
                            ].join(" ")}
                          >
                            <td className="px-4 py-4">
                              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl font-bold text-white shadow-sm ${doc.rank === 1 ? "bg-gradient-to-br from-emerald-500 to-green-600" : doc.rank === 2 ? "bg-gradient-to-br from-teal-500 to-cyan-600" : "bg-gradient-to-br from-slate-400 to-slate-500"}`}>
                                #{doc.rank}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900">{doc.filename}</span>
                                {FEATURE_FLAGS.SHOW_SPECIFIC_BADGES && <SpecificDifferentiationBadge candidate={doc} allCandidates={validatedCandidates} />}
                                <RankingConfidenceBadge candidate={doc} nextCandidate={nextDoc} />
                              </div>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${scoreTextColor(doc.clarity)}`}
                              title="Structure & clarity of the resume (sections, bullet density). Higher = easier to screen."
                            >
                              Structure {doc.clarity}/5 · {scoreLabel(doc.clarity)}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${scoreTextColor(doc.riskHygiene)}`}
                              title="Risk hygiene — higher is safer (fewer red-flag phrases, clearer dates, quantified results)."
                            >
                              Safety {doc.riskHygiene}/5 · {scoreLabel(doc.riskHygiene)}
                            </span>
                            {doc.enhanced?.tieBreakers?.experienceYears != null && doc.enhanced.tieBreakers.experienceYears > 0 && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700"
                                title="Total years of experience inferred from date ranges on the resume."
                              >
                                {doc.enhanced.tieBreakers.experienceYears}y exp
                              </span>
                            )}
                            {doc.enhanced?.tieBreakers?.quantifiedAchievementsCount != null && doc.enhanced.tieBreakers.quantifiedAchievementsCount > 0 && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700"
                                title="Number of bullets with concrete metrics (%, $, growth, counts)."
                              >
                                {doc.enhanced.tieBreakers.quantifiedAchievementsCount} metric{doc.enhanced.tieBreakers.quantifiedAchievementsCount === 1 ? "" : "s"}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          {(() => {
                            const verdict = candidateVerdict({
                              total: doc.total,
                              contextUsed: rankUi.contextUsed,
                              contextFitPercent: doc.contextFitPercent
                            });
                            return (
                              <div className="flex flex-col items-center">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${verdict.color}`}
                                  title={`Recruiter action: ${verdict.blurb}`}
                                >
                                  {verdict.label}
                                </span>
                                <span className="mt-1 text-[11px] text-slate-500">
                                  {verdict.blurb}
                                </span>
                                {!FEATURE_FLAGS.HIDE_RAW_TOTAL && (
                                  <>
                                    <span className="mt-1.5 text-2xl font-bold text-slate-900">{doc.total}</span>
                                    <span className="text-xs font-medium text-slate-500">
                                      out of 30{FEATURE_FLAGS.FIX_PERCENTAGE_BUG ? ` (${calculateConsistentPercentage(doc.total, 30)}%)` : ""}
                                    </span>
                                  </>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        {rankUi.contextUsed && (
                          <td className="px-4 py-4">
                            <div className="flex flex-col items-center">
                              {rankUi.contextKeywords.length < 4 ? (
                                <div className="text-center">
                                  <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">Thin JD</div>
                                  <div className="mt-1 text-[10px] text-slate-500">Add more detail for reliable fit scoring</div>
                                </div>
                              ) : (
                                <>
                                  <div className={`text-2xl font-bold ${contextFitColor(doc.contextFitPercent)}`}>{doc.contextFitPercent}%</div>
                                  {doc.matchedKeywords.length > 0 && (
                                    <div className="mt-2 text-xs text-emerald-700">
                                      ✓ {doc.matchedKeywords.slice(0, 3).join(", ")}
                                    </div>
                                  )}
                                  {doc.missingKeywords.length > 0 && (
                                    <div className="mt-1 text-xs text-red-600 font-medium">
                                      ✗ Missing: {doc.missingKeywords.slice(0, 3).join(", ")}
                                      {doc.missingKeywords.length > 3 && <span className="text-slate-400"> +{doc.missingKeywords.length - 3} more</span>}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <div className="grid gap-2">
                            {doc.dimensions.map((d) => {
                              const isRiskDim = d.dimension === "Risk Signals" || d.dimension === "Risk & Compliance";
                              const displayLabel = isRiskDim ? "Risk Hygiene" : d.dimension;
                              return (
                              <div key={d.dimension} className="rounded border border-slate-200 p-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span
                                    className="font-semibold text-slate-700"
                                    title={isRiskDim ? "Higher score = fewer red flags. 5/5 means no gaps, vague claims, or buzzwords." : undefined}
                                  >
                                    {displayLabel}
                                    {isRiskDim && <span className="ml-1 text-[10px] font-normal text-slate-500">(higher = safer)</span>}
                                  </span>
                                  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${scoreTextColor(d.score)}`}>{d.score}/5 {scoreLabel(d.score)}</span>
                                </div>
                                <div className="mt-1 h-2 w-full rounded-full bg-slate-100">
                                  <div className={`h-2 rounded-full ${scoreBarColor(d.score)}`} style={{ width: `${d.score * 20}%` }} />
                                </div>
                                {d.scoreReason && <div className="mt-1.5 text-xs text-slate-600 italic">{d.scoreReason}</div>}
                              </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <div className="space-y-3">
                            <div>
                              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Risks</div>
                              <div className="mt-2 space-y-2">
                                {doc.risks.slice(0, 2).map((r) => (
                                  <div key={`${doc.id}-${r.riskType}`} className="rounded border border-slate-200 p-2">
                                    <div className="flex items-center justify-between">
                                      <div className="font-semibold text-slate-900 text-xs">{r.riskType}</div>
                                      <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${riskBadge(r.level)}`}>{r.level}</span>
                                    </div>
                                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-700">{r.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div id={`candidate-interview-${doc.id}`} className="scroll-mt-28">
                              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Interview questions</div>
                              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700">{doc.interviewKit.verifyQuestions.slice(0, 2).map((q) => <li key={q}>{q}</li>)}</ul>
                            </div>
                          </div>
                        </td>
                      </tr>,
                      <RankingConfidenceIndicator key={`ind-${doc.id}`} currentCandidate={doc} nextCandidate={nextDoc} colSpan={colCount} />
                    ];
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* ─── 2-doc hiring dashboard ─── */}
          {data.documents.length <= 2 ? (
            <div className="rounded border border-slate-200 bg-white p-6 shadow-sm">
              {data.status !== "COMPLETED" ? (
                <DocumentAnalyzer
                  compact
                  title="Analyzing resumes"
                  subtitle="Usually 15–30 seconds. Comparison will appear when complete."
                />
              ) : (
                <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <button type="button" className={hiringView === "dashboard" ? "rounded bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white" : "rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"} onClick={() => setHiringView("dashboard")}>Hiring dashboard</button>
                  <button type="button" className={hiringView === "attributes" ? "rounded bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white" : "rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"} onClick={() => setHiringView("attributes")}>Raw attributes</button>
                </div>
              </div>

              {hiringView === "dashboard" ? (
                !hiringUi ? (
                  <ResultsSkeleton count={2} />
                ) : (() => {
                  const c1 = hiringUi.candidates[0];
                  const c2 = hiringUi.candidates[1];
                  const c1Label = c1?.candidateName || c1?.filename || "Candidate 1";
                  const c2Label = c2?.candidateName || c2?.filename || "Candidate 2";
                  const t1 = hiringUi.verdict.totals[c1?.filename ?? ""] ?? 0;
                  const t2 = hiringUi.verdict.totals[c2?.filename ?? ""] ?? 0;
                  const maxT = Math.max(t1, t2, 1);
                  const vs = hiringUi.verdict.verdictStrength;

                  return (
                    <>
                      {/* Honest verdict banner */}
                      {vs && (
                        <div className={`mt-5 rounded-lg border-2 p-5 ${strengthBanner(vs.strength)}`}>
                          <div className="flex items-start gap-3">
                            <span className="text-2xl">{strengthIcon(vs.strength)}</span>
                            <div>
                              <div className="text-base font-semibold text-slate-900">{vs.headline}</div>
                              <div className="mt-1 text-sm text-slate-700">{vs.subtext}</div>
                              {(vs.strength === "strong" || vs.strength === "moderate") && (
                                <div className="mt-2 text-sm font-medium text-slate-800">
                                  {vs.strength === "strong" ? "Recommended" : "Relatively stronger"}: {hiringUi.verdict.winnerCandidateName} ({hiringUi.verdict.winnerFilename})
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Fallback if no verdictStrength from API (backward compat) */}
                      {!vs && (
                        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                          <div className="text-sm text-slate-700">{hiringUi.verdict.rationale}</div>
                        </div>
                      )}

                      {/* Score snapshot */}
                      <div className="mt-5 rounded border border-slate-200 p-4">
                        <div className="text-sm font-semibold text-slate-900">
                          Score comparison (
                          {jdStatus === "none"
                            ? "resume quality only — no job description provided"
                            : jdStatus === "limited"
                              ? "resume quality + JD alignment — limited job description provided"
                              : "resume quality + JD alignment"}
                          )
                        </div>
                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                          {[{ label: c1Label, file: c1?.filename, total: t1 }, { label: c2Label, file: c2?.filename, total: t2 }].map((c) => {
                            const isWinner = hiringUi.verdict.winnerFilename === c.file;
                            return (
                              <div key={c.label}>
                                <div className="flex items-center justify-between text-xs text-slate-500">
                                  <span className="font-medium">{c.label} {isWinner && vs?.strength !== "none" && vs?.strength !== "weak" && <span className="text-emerald-600">(Stronger)</span>}</span>
                                  {!FEATURE_FLAGS.HIDE_RAW_TOTAL && (
                                    <span className="font-semibold text-slate-900">{c.total}/30</span>
                                  )}
                                </div>
                                <div className="mt-1 h-3 w-full rounded-full bg-slate-100">
                                  <div className={`h-3 rounded-full ${isWinner && vs?.strength !== "none" ? "bg-emerald-500" : "bg-slate-400"}`} style={{ width: `${Math.round((c.total / maxT) * 100)}%` }} />
                                </div>
                                <div className="mt-1 text-xs text-slate-500">{c.file}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Dimension table */}
                      <div className="mt-6 rounded border border-slate-200">
                        <table className="w-full table-fixed border-collapse text-left text-sm">
                          <thead className="bg-slate-50">
                            <tr className="border-b border-slate-200">
                              <th className="w-[160px] px-4 py-3 font-semibold text-slate-700">Dimension</th>
                              <th className="w-[200px] px-4 py-3 font-semibold text-slate-700">Scores<div className="mt-1 text-xs font-normal text-slate-500">{c1Label} vs {c2Label}</div></th>
                              <th className="w-[340px] px-4 py-3 font-semibold text-slate-700">Evidence</th>
                              <th className="px-4 py-3 font-semibold text-slate-700">Impact</th>
                            </tr>
                          </thead>
                          <tbody>
                            {hiringUi.dimensions.map((row) => (
                              <tr key={row.dimension} className="border-b border-slate-100 align-top">
                                <td className="px-4 py-3 font-semibold text-slate-900">{row.dimension}</td>
                                <td className="px-4 py-3">
                                  <div className="grid gap-2">
                                    {[{ label: c1Label, score: row.aScore }, { label: c2Label, score: row.bScore }].map((s) => (
                                      <div key={s.label}>
                                        <div className="flex items-center justify-between text-xs text-slate-500">
                                          <span>{s.label}</span>
                                          <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${scoreTextColor(s.score)}`}>{s.score}/5</span>
                                        </div>
                                        <div className="mt-1 h-2 w-full rounded-full bg-slate-100">
                                          <div className={`h-2 rounded-full ${scoreBarColor(s.score)}`} style={{ width: `${s.score * 20}%` }} />
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                                <td className="px-4 py-3 align-top">
                                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c1Label}</div>
                                  <div className="mt-1 text-sm text-slate-700 break-words whitespace-normal">{evidenceSnippet(row.aEvidence)}</div>
                                  <div className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{c2Label}</div>
                                  <div className="mt-1 text-sm text-slate-700 break-words whitespace-normal">{evidenceSnippet(row.bEvidence)}</div>
                                </td>
                                <td className="px-4 py-3 text-slate-700 align-top break-words whitespace-normal">
                                  <div className="space-y-2">
                                    <div className="text-sm">{(() => { const b = asBullets(row.whyThisMatters); return b ? <ul className="list-disc space-y-1 pl-5">{b.map((x) => <li key={x}>{x}</li>)}</ul> : row.whyThisMatters; })()}</div>
                                    <div className="text-sm font-semibold text-slate-900">{(() => { const b = asBullets(row.decisionImpact); return b ? <ul className="list-disc space-y-1 pl-5 font-semibold">{b.map((x) => <li key={x}>{x}</li>)}</ul> : row.decisionImpact; })()}</div>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Risks */}
                      <div className="mt-6 rounded border border-slate-200 p-4">
                        <div className="text-sm font-semibold text-slate-900">Risk signals</div>
                        <div className="mt-3 grid gap-4 md:grid-cols-2">
                          {[c1, c2].map((candidate) => {
                            const relevant = hiringUi.risks.filter((r) => r.appliesTo === "both" || r.candidateFilename === candidate?.filename);
                            const label = candidate?.candidateName || candidate?.filename || "Candidate";
                            return (
                              <div key={candidate?.filename || label} className="rounded border border-slate-200 p-4">
                                <div className="text-sm font-semibold text-slate-900">{label}</div>
                                <div className="mt-1 text-xs text-slate-500">{candidate?.filename}</div>
                                <div className="mt-3 space-y-2">
                                  {relevant.slice(0, 4).map((risk) => (
                                    <div key={`${risk.riskType}-${risk.observedSignal}`} className="flex items-start gap-2">
                                      <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${riskBadge(risk.riskLevel)}`}>{risk.riskLevel}</span>
                                      <div className="text-sm text-slate-700">
                                        <div className="font-semibold">{risk.riskType}</div>
                                        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                                          {(risk.bullets?.length > 0 ? risk.bullets : [risk.observedSignal, `Fix: ${risk.recommendation}`]).map((b) => <li key={b}>{b}</li>)}
                                        </ul>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : (
                /* Raw attributes view */
                <div className="mt-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                    <div>Status: {data.status}</div>
                    <div>{data.rows.length === 0 ? "Extraction in progress." : `${data.rows.length} attributes compared.`}</div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50">
                          <th className="px-3 py-2 font-semibold text-slate-700">Attribute</th>
                          {data.documents.map((doc) => <th key={doc.id} className="px-3 py-2 font-semibold text-slate-700">{doc.filename}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {data.rows.map((row) => (
                          <tr key={row.key} className="border-b border-slate-100">
                            <td className="px-3 py-2 font-medium text-slate-700">{row.displayName}</td>
                            {data.documents.map((doc) => <td key={doc.id} className="px-3 py-2 text-slate-600">{row.values[doc.id] || "\u2014"}</td>)}
                          </tr>
                        ))}
                        {data.rows.length === 0 && (
                          <tr><td className="px-3 py-6 text-center text-sm text-slate-500" colSpan={data.documents.length + 1}>Waiting for extraction to complete.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
                </>
              )}
            </div>
          ) : null}
        </div>
      )}
      </div>
    </div>
  );
}
