"use client";

import Link from "next/link";
import { ThankYouCard } from "@/components/feedback/ThankYouCard";

export function ThankYouContent({ usefulnessRating }: { usefulnessRating: number }) {
  return (
    <div className="relative mx-auto max-w-xl py-6">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
        <div className="absolute -top-36 -right-40 h-[480px] w-[480px] rounded-full bg-[#EFF6FF] blur-[100px]" />
        <div className="absolute -bottom-32 -left-32 h-[480px] w-[480px] rounded-full bg-[#F3E8FF] blur-[100px]" />
      </div>
      <div className="mb-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 transition-colors hover:text-indigo-700">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back to app
        </Link>
      </div>
      <div className="rounded-3xl border border-white/40 bg-white/70 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.05)] backdrop-blur-xl sm:p-8">
        <ThankYouCard usefulnessRating={usefulnessRating} />
      </div>
    </div>
  );
}
