import Link from "next/link";
import { ContactEmail } from "./ContactEmail";
import { SocialShare } from "./SocialShare";
import { Wordmark } from "./Wordmark";

export function Footer() {
  return (
    <footer className="bg-pine text-mint [&_.link:hover]:text-mark [&_.link]:font-medium [&_.link]:text-white">
      <div className="page flex flex-col gap-7 py-10 md:flex-row md:items-start md:justify-between">
        <div>
          <Wordmark onDark />
          <p className="mt-4">
            Questions? Email <ContactEmail />
          </p>
        </div>
        <div className="space-y-4 md:text-right">
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3 md:justify-end">
            <Link className="link" href="/feedback">Send feedback</Link>
            <Link className="link" href="/terms">Terms</Link>
            <Link className="link" href="/privacy">Privacy</Link>
          </nav>
          <SocialShare />
        </div>
      </div>
    </footer>
  );
}
