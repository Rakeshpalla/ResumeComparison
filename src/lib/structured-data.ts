/**
 * SEO: JSON-LD structured data (Organization, WebSite, SoftwareApplication, BreadcrumbList, FAQPage).
 * Injected in <head> via StructuredData component for search engines and rich results.
 */
import { CONTACT_EMAIL } from "../components/ContactEmail";
import { getBaseUrl } from "./metadata";

const SITE_NAME = "HireSignal";

export function organizationSchema() {
  const baseUrl = getBaseUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${baseUrl}/#organization`,
    name: SITE_NAME,
    alternateName: ["Hire Signal", "Resume Comparison Tool"],
    url: baseUrl,
    logo: `${baseUrl}/icon.png?v=2`,
    description: "Free resume comparison tool. Compare 2-500 resumes (PDF/DOCX) side-by-side in minutes. Built for hiring managers and recruiters to shortlist candidates.",
    sameAs: [
      process.env.NEXT_PUBLIC_TWITTER_URL,
      process.env.NEXT_PUBLIC_LINKEDIN_URL,
      process.env.NEXT_PUBLIC_FACEBOOK_URL,
    ].filter(Boolean) as string[],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "Customer Service",
      email: CONTACT_EMAIL,
      url: `${baseUrl}/feedback`,
    },
  };
}

export function webSiteSchema() {
  const baseUrl = getBaseUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    name: SITE_NAME,
    url: baseUrl,
    inLanguage: "en-US",
    description: "Free resume comparison tool. Upload 2-500 resumes, get side-by-side analysis, scoring, and hiring recommendations in minutes. Built for hiring managers and recruiters.",
  };
}

export function softwareApplicationSchema() {
  const baseUrl = getBaseUrl();
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    browserRequirements: "Requires JavaScript. Modern evergreen browser.",
    url: baseUrl,
    description: "Compare 2-500 resumes in minutes. Side-by-side analysis, skills gap detection, scoring, and hiring recommendations. Free. Built for hiring managers and recruiters to shortlist candidates.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: [
      "Compare 2-500 resumes (PDF/DOCX) at once",
      "Side-by-side analysis and smart ranking",
      "Skills gap and fit scoring",
      "Hiring recommendations",
      "Same scoring criteria for every resume",
    ],
  };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  const baseUrl = getBaseUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${baseUrl}${item.path}`,
    })),
  };
}

export function faqSchema(faq: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((q) => ({
      "@type": "Question",
      name: q.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: q.answer,
      },
    })),
  };
}
