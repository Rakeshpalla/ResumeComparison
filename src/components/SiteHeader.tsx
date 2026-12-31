import Link from "next/link";
import { Wordmark } from "./Wordmark";

/** Header for pages outside the ranking flow. */
export function SiteHeader() {
  return (
    <header className="border-b border-rule bg-white">
      <div className="page flex items-center justify-between gap-4 py-4">
        <Wordmark />
        <Link href="/upload" className="btn">
          Rank resumes
        </Link>
      </div>
    </header>
  );
}
