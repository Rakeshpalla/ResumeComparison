/**
 * App layout (upload, compare): SEO via buildMetadata, header/footer. All links use <Link> (accessible <a href>).
 */
import type { ReactNode } from "react";
import { Footer } from "../../components/Footer";
import { Wordmark } from "../../components/Wordmark";
import { HeaderActions } from "../../components/HeaderActions";
import { buildMetadata } from "../../lib/metadata";

export const metadata = buildMetadata({
  title: "Dashboard",
  description:
    "Upload resumes and compare candidates. Structured resume comparison tool.",
});

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-rule">
        <div className="page flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
          <Wordmark />
          <HeaderActions />
        </div>
      </header>
      <main className="page flex-1 py-8 md:py-12">{children}</main>
      <Footer />
    </div>
  );
}
