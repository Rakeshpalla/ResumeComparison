import type { ReactNode } from "react";
import { Footer } from "../../components/Footer";
import { Wordmark } from "../../components/Wordmark";
import { buildMetadata } from "../../lib/metadata";

export const metadata = buildMetadata({
  title: "Resume Comparison Tool",
  description:
    "Structured resume comparison. Compare 2-25 resumes (PDF/DOCX) and get hiring insights. Make better hiring decisions, faster.",
});

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-rule">
        <div className="page py-3">
          <Wordmark />
        </div>
      </header>
      <main className="page flex-1 py-8 md:py-12">{children}</main>
      <Footer />
    </div>
  );
}
