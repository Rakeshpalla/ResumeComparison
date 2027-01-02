/**
 * Login layout: SEO metadata (title, description, path /login), redirect to upload when guest-only.
 */
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { buildMetadata } from "../../../lib/metadata";

export const metadata = buildMetadata({
  title: "Sign In",
  description:
    "Sign in to HireSignal. Compare 2-500 resumes (PDF/DOCX) and get structured analysis.",
  path: "/login",
  noIndex: true,
});

export default function LoginLayout({ children }: { children: ReactNode }) {
  if (process.env.REQUIRE_LOGIN !== "true") {
    redirect("/upload");
  }
  return <>{children}</>;
}
