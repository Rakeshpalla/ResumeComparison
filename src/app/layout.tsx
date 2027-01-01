/**
 * Root layout: SEO (metadata, viewport), JSON-LD, analytics.
 * All pages inherit canonical, OG, Twitter, robots from buildMetadata in layouts.
 */
import "./globals.css";
import type { ReactNode } from "react";
import { Figtree } from "next/font/google";
import type { Viewport } from "next";
import { buildMetadata, getBaseUrl } from "../lib/metadata";
import { organizationSchema, webSiteSchema, softwareApplicationSchema, faqSchema } from "../lib/structured-data";
import { StructuredData } from "../components/StructuredData";
import { FAQ } from "../lib/faq";
import { Analytics } from "../components/Analytics";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0E3B32",
};

export const metadata = {
  ...buildMetadata({
    title: "HireSignal | AI Resume Screening for Recruiters",
    description:
      "AI-powered resume screening for solo recruiters. Upload up to 500 candidates, get a structured shortlist in minutes. Free to use, no credit card required.",
    path: "/",
  }),
  metadataBase: new URL(getBaseUrl()),
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    title: "HireSignal",
    statusBarStyle: "default",
  },
  // No `icons` here: Next.js links app/icon.png and app/apple-icon.png itself, with a hash in the
  // address. Browsers keep /icon.png for a year, so a fixed address would go on showing an old logo.
};

const figtree = Figtree({ subsets: ["latin"], display: "swap", variable: "--font-sans" });

export default function RootLayout({ children }: { children: ReactNode }) {
  const schemas = [organizationSchema(), webSiteSchema(), softwareApplicationSchema(), faqSchema(FAQ)];
  return (
    <html lang="en" className={figtree.variable}>
      <head>
        <StructuredData data={schemas} />
        <link rel="alternate" type="text/plain" title="LLM site summary" href={`${getBaseUrl()}/llms.txt`} />
      </head>
      <body>
        <div className="min-h-screen">{children}</div>
        <Analytics />
      </body>
    </html>
  );
}
