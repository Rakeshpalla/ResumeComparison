"use client";

/**
 * Thank You card: personalized tip by rating and social share.
 */
export function ThankYouCard({ usefulnessRating }: { usefulnessRating: number }) {
  const tipBlock = getTipBlock(usefulnessRating);
  const shareUrl = typeof window !== "undefined" ? window.location.origin + "/feedback" : "";
  const tweetText = `I just tried HireSignal: rank 2 to 500 resumes and see the reasons behind each score.`;
  const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(shareUrl)}`;

  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-mint px-5 py-6 md:px-7">
        <h2 className="subheading">A tip for next time</h2>
        <p className="mt-2">{tipBlock}</p>
      </div>
      <div className="rounded-2xl bg-white px-5 py-6 md:px-7">
        <p>Know someone with a pile of resumes?</p>
        <a href={tweetUrl} target="_blank" rel="noopener noreferrer" className="btn-quiet mt-3">
          Share on X (Twitter)
        </a>
      </div>
    </div>
  );
}

/**
 * Returns the tip copy based on usefulness rating (Q5).
 */
function getTipBlock(rating: number): string {
  if (rating >= 4) {
    return "Use the scores to plan structured interview questions.";
  }
  if (rating >= 2) {
    return "Paste a job description with your resumes. Without one we can't check them against the job.";
  }
  return "Sorry it wasn't useful. Paste a job description with your resumes if you didn't this time: without one we can't check them against the job.";
}
