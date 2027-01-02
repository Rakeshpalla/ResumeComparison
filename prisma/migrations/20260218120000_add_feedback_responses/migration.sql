-- CreateTable
CREATE TABLE "feedback_responses" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "role" TEXT,
    "resumes_per_role" TEXT,
    "previous_method" TEXT,
    "pain_point" TEXT,
    "usefulness_rating" INTEGER,
    "valuable_features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confidence_after" TEXT,
    "missing_features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missing_other" TEXT,
    "open_feedback" TEXT,
    "disappear_reaction" TEXT,
    "would_recommend" TEXT,
    "email" TEXT,

    CONSTRAINT "feedback_responses_pkey" PRIMARY KEY ("id")
);
