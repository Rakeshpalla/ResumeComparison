import { ConsentChoice } from "../../../components/ConsentChoice";
import { ContactEmail } from "../../../components/ContactEmail";
import { LegalPage } from "../../../components/LegalPage";
import { RETENTION_DAYS } from "../../../lib/limits";
import { buildMetadata } from "../../../lib/metadata";

export const metadata = buildMetadata({
  title: "Privacy Policy",
  description:
    "Privacy Policy for HireSignal: what data we collect, how we use it, and your choices. We respect your privacy.",
  path: "/privacy",
});

const SECTIONS = [
  {
    title: "Overview",
    body: (
      <>
        HireSignal (&quot;we,&quot; &quot;our,&quot; or &quot;the Service&quot;) respects your privacy.
        This policy describes what data we collect, how we use it, and your choices.
      </>
    )
  },
  {
    title: "Data We Collect",
    body: (
      <>
        We collect: (a) account information (e.g. email, hashed password); (b) documents you upload
        (resumes, job descriptions) and metadata; (c) usage data (e.g. session activity) necessary to
        operate and improve the Service.
      </>
    )
  },
  {
    title: "How We Use Data",
    body: (
      <>
        We use your data to: provide and maintain the Service, process comparisons,
        enforce our Terms of Service, and improve our product. We do not sell your personal data
        or documents to third parties.
      </>
    )
  },
  {
    title: "Storage and Retention",
    body: (
      <>
        We read the text of each resume and save it in our database at Neon, together with the file name and the
        scores. The file itself is not stored. Files uploaded before December 31, 2026 were stored with our hosting
        provider, Vercel, at web addresses that open without a login. They are deleted together
        with their batch.
        <span className="mt-3 block">
          We delete each batch automatically {RETENTION_DAYS} days after you create it, including the resume text,
          file names, checklist and scores. You can delete a batch sooner from its results page. Our database provider
          can keep backups for a short time after that. To have an account or anything else deleted, email{" "}
          <ContactEmail />.
        </span>
      </>
    )
  },
  {
    title: "Sharing",
    body: (
      <>
        We may share data with service providers that help us operate the Service (e.g. hosting,
        databases, visitor statistics). We may disclose data when required by law or to
        protect our rights and safety.
        <span className="mt-3 block">
          To score resumes, we send the resume text and job description to Anthropic, the company behind Claude. Before
          that, we hide the names, contact details and similar personal details we can find. This is automatic and can
          miss some. We don't send the file name.
        </span>
      </>
    )
  },
  {
    title: "Security",
    body: (
      <>
        Data is sent over HTTPS and passwords are hashed. To stop misuse, we count requests using a scrambled form of
        your IP address, which is deleted within about two days. You are responsible for keeping your password secure.
      </>
    )
  },
  {
    title: "Your Rights",
    body: (
      <>
        Depending on your jurisdiction, you may have rights to access, correct, delete, or export
        your data. Email <ContactEmail /> to exercise these rights.
      </>
    )
  },
  {
    title: "Cookies and Visitor Statistics",
    body: (
      <>
        We use one cookie to keep your session open, and we save your job description and your choices in your
        browser. The Service needs these to work.
        <span className="mt-3 block">
          If you agree, we also use Google Analytics. It sets its own cookies and tells Google and us which pages you
          visit, what kind of device and browser you use, your approximate location, how many resumes you rank at once
          and whether you added a job description. If you send feedback, it also records your role and whether you
          would recommend us. We never send it your resumes, job descriptions or results, and we do not use it for
          advertising.
        </span>
        <span className="mt-3 block">
          Our hosting provider, Vercel, also counts page views for us. It does this without cookies.
        </span>
        <ConsentChoice />
      </>
    )
  },
  {
    title: "Changes",
    body: (
      <>
        We may update this policy from time to time. We will indicate the &quot;Last updated&quot; date above.
        Continued use after changes constitutes acceptance.
      </>
    )
  },
  {
    title: "Contact",
    body: (
      <>
        For privacy-related questions or requests, email <ContactEmail />.
      </>
    )
  }
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" updated="January 2, 2027" sections={SECTIONS} />;
}
