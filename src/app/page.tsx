import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Wordmark } from "@/components/Wordmark";
import { FAQ } from "@/lib/faq";

// Fictional resumes, scored by HireSignal itself. The page labels them "Sample data".
const SAMPLE = [
  { name: "Dana Example", gap: "Experiment design", fit: 85, score: 21 },
  { name: "Fay Mock", gap: "5+ years in product management", fit: 45, score: 15 },
  { name: "Eli Sample", gap: "Product management", fit: 5, score: 9 },
  { name: "Gus Test", gap: "Product management", fit: 0, score: 11 }
];

const COMPARISON = [
  {
    topic: "Scoring",
    chatgpt: "You write the instructions and check they were applied the same way to everyone.",
    hiresignal: "The same six criteria for every resume, each scored out of 5 with a reason."
  },
  {
    topic: "What you get",
    chatgpt: "A written answer in whatever format you ask for.",
    hiresignal: "One ranked table, then strengths, gaps and interview questions for each person."
  },
  {
    topic: "Follow-up questions",
    chatgpt: "Ask anything and keep going.",
    hiresignal: "Not possible. You can change the job description and rank again."
  },
  {
    topic: "Other hiring work",
    chatgpt: "Job ads, emails, research and more.",
    hiresignal: "None. It only ranks resumes."
  },
  { topic: "Mistakes", chatgpt: "Yes. Check its work.", hiresignal: "Yes. Check its work." }
];

const HANDLING = [
  {
    title: "Your files are stored",
    body: "Resumes travel over HTTPS to our hosting provider, Vercel. The text we read from them goes into our database at Neon."
  },
  {
    title: "The text goes to an AI provider",
    body: "To score a resume, we send its text, its file name and your job description to Anthropic, the company behind Claude."
  },
  {
    title: "Nothing is deleted automatically yet",
    body: "Files and text stay stored after you finish. Each file also has a long, hard-to-guess web address that opens without a login."
  }
];

export default function HomePage() {
  return (
    <>
      <header className="border-b border-rule">
        <div className="page flex items-center justify-between gap-4 py-3">
          <Wordmark />
          <nav aria-label="Main" className="flex items-center gap-6 text-[15px]">
            <a className="link hidden sm:inline" href="#how-it-works">
              How it works
            </a>
            <a className="link" href="#pricing">
              Pricing
            </a>
          </nav>
        </div>
      </header>

      <main>
        <section className="page grid gap-10 pb-16 pt-12 md:pb-24 md:pt-20 lg:grid-cols-[1fr_1.05fr] lg:items-start lg:gap-16">
          <div>
            <h1 className="text-[36px] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-[56px]">
              Rank a pile of resumes against one job.
            </h1>
            <p className="mt-6 max-w-[34ch] text-lg leading-relaxed text-ink-soft md:text-xl">
              Add the job description and the resumes. See who to read first, and why.
            </p>
            <Link href="/upload" className="btn mt-8 text-lg">
              Rank your resumes
            </Link>
          </div>

          <figure className="min-w-0 border-t-4 border-ink">
            <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-[15px]">
              <span className="font-semibold">Senior Product Manager, Payments</span>
              <span className="text-muted">Sample data</span>
            </figcaption>
            <table className="w-full border-t border-rule text-left text-[15px]">
              <thead>
                <tr className="border-b border-rule text-muted">
                  <th scope="col" className="w-8 py-2 font-medium">#</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Candidate</th>
                  <th scope="col" className="whitespace-nowrap py-2 pr-4 text-right font-medium">Job fit</th>
                  <th scope="col" className="py-2 text-right font-medium">Score</th>
                </tr>
              </thead>
              <tbody>
                {SAMPLE.map((c, i) => (
                  <tr key={c.name} className="border-b border-rule align-top">
                    <td className="py-3 tabular-nums text-muted">{i + 1}</td>
                    <td className="py-3 pr-3">
                      <span className="block text-[17px] font-bold">{c.name}</span>
                      <span className="text-muted">Not shown: {c.gap}</span>
                    </td>
                    <td className="py-3 pr-4 text-right text-[17px] font-semibold tabular-nums">{c.fit}%</td>
                    <td className="whitespace-nowrap py-3 text-right text-[17px] font-semibold tabular-nums">
                      {c.score}
                      <span className="font-normal text-muted">/30</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="pt-3 text-[15px] text-muted">Ranked by job fit first, then by score.</p>
          </figure>
        </section>

        <section className="bg-wash py-14 md:py-20" aria-labelledby="example-heading">
          <div className="page">
            <h2 id="example-heading" className="text-[22px] font-bold tracking-tight md:text-[26px]">
              Where a score comes from
            </h2>
            <dl className="mt-8 border-t border-ink">
              <div className="grid gap-1 border-b border-rule py-5 md:grid-cols-[220px_1fr] md:gap-8">
                <dt className="text-muted">The job asks for</dt>
                <dd className="text-lg">Leading a cross-functional team</dd>
              </div>
              <div className="grid gap-2 border-b border-rule py-6 md:grid-cols-[220px_1fr] md:gap-8 md:py-9">
                <dt className="text-muted">The resume says</dt>
                <dd className="text-[22px] font-medium leading-[1.55] md:text-[32px] md:leading-[1.45] pr-2">
                  <mark className="marked">Led a team of 6 engineers and 2 designers on card and wallet payments.</mark>
                </dd>
              </div>
              <div className="grid gap-1 border-b border-rule py-5 md:grid-cols-[220px_1fr] md:gap-8">
                <dt className="text-muted">The score</dt>
                <dd className="text-lg">
                  <strong className="font-bold">Scope &amp; Seniority: 4 of 5.</strong> Led a cross-functional team of 8 with clear ownership, but doesn&apos;t
                  state revenue or business impact.
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-[15px] text-muted">
              Sample data. We only highlight text that is in the resume word for word.
            </p>
          </div>
        </section>

        <section id="how-it-works" className="page grid gap-6 py-14 md:grid-cols-[1fr_2fr] md:gap-12 md:py-20">
          <h2 className="text-[22px] font-bold tracking-tight md:text-[26px]">How it works</h2>
          <ol className="list-inside list-decimal space-y-3 text-lg marker:font-bold md:text-xl">
            <li>Paste the job description.</li>
            <li>Add 2 to 25 resumes.</li>
            <li>Read the ranking, then open anyone to see the reasons.</li>
          </ol>
        </section>

        <section className="page border-t border-rule py-14 md:py-20" aria-labelledby="chatgpt-heading">
          <h2 id="chatgpt-heading" className="max-w-[20ch] text-[28px] font-extrabold leading-tight tracking-tight md:text-[36px]">
            Should you just use ChatGPT?
          </h2>
          <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-ink-soft">
            For one or two resumes, or to talk a candidate through, it&apos;s a good choice. HireSignal is for
            ranking a batch against the same six criteria.
          </p>
          <table className="mt-8 w-full border-t-2 border-ink text-left text-[15px] md:text-base">
            <thead className="sr-only md:not-sr-only md:table-header-group">
              <tr>
                <th scope="col" className="w-1/5 py-3 pr-6 font-medium text-muted">
                  <span className="sr-only">Topic</span>
                </th>
                <th scope="col" className="w-2/5 py-3 pr-6 font-bold">ChatGPT</th>
                <th scope="col" className="w-2/5 py-3 font-bold">HireSignal</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((r) => (
                <tr key={r.topic} className="block border-t border-rule py-4 align-top md:table-row md:py-0">
                  <th scope="row" className="block pb-2 font-bold md:table-cell md:py-4 md:pr-6 md:font-semibold">
                    {r.topic}
                  </th>
                  <td className="block pb-2 md:table-cell md:py-4 md:pr-6">
                    <span className="text-muted md:hidden">ChatGPT: </span>
                    {r.chatgpt}
                  </td>
                  <td className="block md:table-cell md:py-4">
                    <span className="text-muted md:hidden">HireSignal: </span>
                    {r.hiresignal}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="bg-wash py-14 md:py-20" aria-labelledby="handling-heading">
          <div className="page grid gap-8 md:grid-cols-[1fr_2fr] md:gap-12">
            <div>
              <h2 id="handling-heading" className="text-[22px] font-bold tracking-tight md:text-[26px]">
                What happens to the resumes you upload
              </h2>
              <p className="mt-3 text-[15px] text-muted">
                Only upload resumes you&apos;re allowed to share this way.{" "}
                <Link className="link" href="/privacy">
                  Read the privacy policy
                </Link>
              </p>
            </div>
            <dl>
              {HANDLING.map((h) => (
                <div key={h.title} className="border-t border-rule py-5 first:border-t-0 first:pt-0">
                  <dt className="text-lg font-bold">{h.title}</dt>
                  <dd className="mt-1 max-w-[60ch] leading-relaxed text-ink-soft">{h.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="pricing" className="page py-14 md:py-24">
          <h2 className="text-[22px] font-bold tracking-tight md:text-[26px]">Pricing</h2>
          <p className="mt-3 text-[44px] font-extrabold leading-none tracking-[-0.03em] md:text-[72px]">Free.</p>
          <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-ink-soft">
            There is no paid plan. You don&apos;t need a card or an account.
          </p>
          <Link href="/upload" className="btn mt-6">
            Rank your resumes
          </Link>
        </section>

        <section className="page grid gap-6 border-t border-rule py-14 md:grid-cols-[1fr_2fr] md:gap-12 md:py-20" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-[22px] font-bold tracking-tight md:text-[26px]">Questions</h2>
          <dl>
            {FAQ.map((f) => (
              <div key={f.question} className="border-t border-rule py-5 first:border-t-0 first:pt-0">
                <dt className="text-lg font-bold">{f.question}</dt>
                <dd className="mt-1 max-w-[60ch] leading-relaxed text-ink-soft">{f.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <Footer />
    </>
  );
}
