/**
 * Feedback layout: SEO metadata, BreadcrumbList JSON-LD, header/footer.
 */
import type { ReactNode } from "react";
import { buildMetadata } from "../../lib/metadata";
import { breadcrumbSchema } from "../../lib/structured-data";
import { StructuredData } from "@/components/StructuredData";
import { SiteHeader } from "@/components/SiteHeader";
import { Footer } from "@/components/Footer";

export const metadata = buildMetadata({
  title: "Feedback",
  description:
    "Share feedback on HireSignal. Help us improve the tool for hiring managers and recruiters.",
  path: "/feedback",
});

const FEEDBACK_BREADCRUMB = breadcrumbSchema([
  { name: "Home", path: "/" },
  { name: "Feedback", path: "/feedback" },
]);

export default function FeedbackLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <StructuredData data={FEEDBACK_BREADCRUMB} />
      <SiteHeader />
      <main className="flex-1 bg-sand">
        <div className="page pb-16 pt-9 md:pt-12">{children}</div>
      </main>
      <Footer />
    </div>
  );
}
