"use client";

export function ThankYouCard({ usefulnessRating }: { usefulnessRating: number }) {
  const tipBlock = getTipBlock(usefulnessRating);
  const shareUrl = typeof window !== "undefined" ? window.location.origin + "/feedback" : "";
  const tweetText = `I just tried the Resume Comparison Engine — compare 2–25 resumes side-by-side with smart ranking. Worth a look for hiring managers.`;
  const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(shareUrl)}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/90 p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100">
            <svg className="h-5 w-5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-emerald-900">Thank you!</h3>
            <p className="text-sm font-medium text-emerald-800/80">Your feedback was saved.</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-indigo-200/60 bg-indigo-50/80 p-5 shadow-sm">
        <h4 className="font-semibold text-indigo-800">Your personalized tip</h4>
        <p className="mt-2 text-sm font-medium text-indigo-700">{tipBlock}</p>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-sm">
        <p className="mb-3 text-sm font-semibold text-slate-700">
          Help other hiring managers discover this →
        </p>
        <a
          href={tweetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1DA1F2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1a8cd8]"
        >
          Share on X (Twitter)
        </a>
      </div>
    </div>
  );
}

function getTipBlock(rating: number): string {
  if (rating >= 4) {
    return "Pro tip: Use the candidate scoring matrix to build a structured interview scorecard — it reduces bias by 40%.";
  }
  if (rating >= 2) {
    return "We're improving the comparison depth. In the meantime, try uploading a job description alongside resumes for sharper results.";
  }
  return "We're sorry it didn't land. Would you be open to a 5-min call so we can fix this for you? Book a time here: https://calendly.com (placeholder).";
}
