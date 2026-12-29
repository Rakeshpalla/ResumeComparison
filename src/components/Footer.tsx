import Link from "next/link";
import { SocialShare } from "./SocialShare";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-rule">
      <div className="page flex flex-col gap-5 py-8 text-[15px] text-muted md:flex-row md:items-start md:justify-between">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3">
          <Link className="link" href="/feedback">Send feedback</Link>
          <Link className="link" href="/terms">Terms</Link>
          <Link className="link" href="/privacy">Privacy</Link>
        </nav>
        <SocialShare />
      </div>
    </footer>
  );
}
