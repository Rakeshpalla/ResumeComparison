"use client";

import Link from "next/link";
import { ThankYouCard } from "@/components/feedback/ThankYouCard";

export function ThankYouContent({ usefulnessRating }: { usefulnessRating: number }) {
  return (
    <div className="max-w-[42.5rem]">
      <h1 className="title">Thank you</h1>
      <p className="mb-7 mt-2 text-[1.1875rem] text-muted">Your feedback was saved.</p>
      <ThankYouCard usefulnessRating={usefulnessRating} />
      <Link href="/upload" className="btn mt-7">Rank more resumes</Link>
    </div>
  );
}
