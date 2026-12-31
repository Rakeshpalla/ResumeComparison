import Link from "next/link";
import { ContactEmail } from "../../../components/ContactEmail";
import { LegalPage } from "../../../components/LegalPage";
import { buildMetadata } from "../../../lib/metadata";

export const metadata = buildMetadata({
  title: "Terms of Service",
  description:
    "Terms of Service for HireSignal: acceptance, service description, your responsibilities, and limitations.",
  path: "/terms",
});

const SECTIONS = [
  {
    title: "Acceptance",
    body: (
      <>
        By using HireSignal (&quot;Service&quot;), you agree to these Terms of Service.
        If you do not agree, do not use the Service.
      </>
    )
  },
  {
    title: "Description of Service",
    body: (
      <>
        The Service allows you to upload resumes and job descriptions and compare candidates. We may change or discontinue features with reasonable notice where possible.
      </>
    )
  },
  {
    title: "Your Responsibilities",
    body: (
      <>
        You are responsible for: (a) keeping your account credentials secure; (b) ensuring you have
        the right to upload any documents you provide; (c) complying with applicable laws when using the Service.
      </>
    )
  },
  {
    title: "Acceptable Use",
    body: (
      <>
        You may not use the Service for illegal purposes, to infringe others&apos; rights, or to
        attempt to gain unauthorized access to our systems or other users&apos; data.
      </>
    )
  },
  {
    title: "Data and Privacy",
    body: (
      <>
        Our handling of data is described in our{" "}
        <Link href="/privacy" className="link">Privacy Policy</Link>.
      </>
    )
  },
  {
    title: "Disclaimer",
    body: (
      <>
        The Service is provided as is. We do not guarantee uninterrupted operation. Results are for
        assistance only and do not constitute legal or professional advice.
      </>
    )
  },
  {
    title: "Limitation of Liability",
    body: (
      <>
        To the extent permitted by law, we are not liable for indirect or consequential damages
        arising from your use of the Service.
      </>
    )
  },
  {
    title: "Changes and Contact",
    body: (
      <>
        We may update these terms from time to time. For questions, email <ContactEmail />.
      </>
    )
  }
];

export default function TermsPage() {
  return <LegalPage title="Terms of Service" updated="December 30, 2026" sections={SECTIONS} />;
}
