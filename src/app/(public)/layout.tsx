import type { ReactNode } from "react";
import { Footer } from "../../components/Footer";
import { SiteHeader } from "../../components/SiteHeader";
import { buildMetadata } from "../../lib/metadata";

export const metadata = buildMetadata({
  title: "Resume Comparison Tool",
  description:
    "Structured resume comparison. Compare 2-500 resumes (PDF/DOCX) and get hiring insights. Make better hiring decisions, faster.",
});

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
