"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function CompareError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Compare page error:", error);
  }, [error]);

  return (
    <section role="alert" className="max-w-[640px]">
      <h1 className="text-[28px] font-extrabold tracking-tight md:text-[36px]">This page stopped working</h1>
      <p className="mt-3 text-[17px] text-ink-soft">Your resumes are still saved. Try again, or start a new batch.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn" onClick={reset}>
          Try again
        </button>
        <Link href="/upload" className="btn-quiet">
          Back to upload
        </Link>
      </div>
    </section>
  );
}
