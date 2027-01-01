"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function CompareError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Compare page error:", error);
  }, [error]);

  return (
    <section role="alert" className="max-w-[40rem]">
      <h1 className="title">This page stopped working</h1>
      <p className="mt-3 text-[1.0625rem] text-ink">Your resumes are still saved. Try again, or start a new batch.</p>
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
