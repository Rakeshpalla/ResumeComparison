"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function UploadError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Upload page error:", error);
  }, [error]);

  const requireLogin = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true";
  return (
    <section role="alert" className="max-w-[40rem]">
      <h1 className="title">This page stopped working</h1>
      <p className="mt-3 text-[1.0625rem]">Try again. You may need to add your resumes once more.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn" onClick={reset}>
          Try again
        </button>
        <Link href={requireLogin ? "/login" : "/"} className="btn-quiet">
          {requireLogin ? "Back to sign in" : "Go to the homepage"}
        </Link>
      </div>
    </section>
  );
}
