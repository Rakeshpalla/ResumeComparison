import type { ReactNode } from "react";
import Link from "next/link";
import { ContactEmail } from "../components/ContactEmail";
import { Footer } from "@/components/Footer";
import { Wordmark } from "@/components/Wordmark";
import { FAQ } from "@/lib/faq";
import { RETENTION_DAYS } from "@/lib/limits";

// Fictional resumes, scored by HireSignal itself. The page labels them "Sample data".
const SAMPLE = [
  { name: "Dana Example", initials: "DE", note: "Led a team of 8", fit: 85, avatar: "bg-[#BFE3D2] text-[#0B4A39]", pill: "bg-ok-soft text-ok", bar: "bg-brand" },
  { name: "Fay Mock", initials: "FM", note: "Strong SQL, less product work", fit: 45, avatar: "bg-[#FFD9A8] text-[#6B3F00]", pill: "bg-warn-soft text-warn", bar: "bg-warn-bar" },
  { name: "Eli Sample", initials: "ES", note: "Marketing background", fit: 5, avatar: "bg-[#F9C4B6] text-[#7C2413]", pill: "bg-bad-soft text-bad", bar: "bg-coral" }
];

const FILES = [
  { name: "Dana_Example.pdf", status: "Ready", ok: true },
  { name: "Fay_Mock.docx", status: "Ready", ok: true },
  { name: "Old_scan.pdf", status: "Can't read", ok: false }
];

const COMPARISON = [
  {
    topic: "Scoring",
    chatgpt: "You write the instructions and check they were applied to everyone.",
    hiresignal: "The same checklist, approved by you, for every resume, with evidence for each item."
  },
  {
    topic: "What you get",
    chatgpt: "A written answer in any format you ask for.",
    hiresignal: "A ranked list, gaps and interview questions."
  },
  {
    topic: "Follow-up questions",
    chatgpt: "Ask anything and keep going.",
    hiresignal: "Not possible. Change the job and rank again."
  },
  { topic: "Mistakes", chatgpt: "Yes. Check its work.", hiresignal: "Yes. Check its work." }
];

const HANDLING = [
  { title: "We don't keep your files", body: "We read the text and save it, with the scores, in our database at Neon. The file itself is not stored." },
  { title: "The text goes to an AI provider", body: "We send the resume text and job description to Anthropic, the company behind Claude, for scoring. First we hide the names and contact details we find." },
  { title: `Deleted after ${RETENTION_DAYS} days`, body: "The saved text and scores are then removed automatically. You can also delete a batch yourself from its results page." }
];

function Step({ title, body, tone, children }: { title: string; body: string; tone: string; children: ReactNode }) {
  return (
    <li className={`flex flex-col overflow-hidden rounded-2xl px-6 pt-6 md:px-7 md:pt-7 ${tone}`}>
      <h3 className="subheading">{title}</h3>
      <p className="mb-6 mt-1.5">{body}</p>
      <div className="mt-auto min-h-[9.875rem] rounded-t-xl bg-white p-[1.125rem] text-[0.9375rem]">{children}</div>
    </li>
  );
}

function List({ items }: { items: { title: string; body: string }[] }) {
  return (
    <dl>
      {items.map((item) => (
        <div key={item.title} className="border-b border-rule pb-6 pt-6 first:pt-0 last:border-0 last:pb-0">
          <dt className="text-[1.1875rem] font-bold text-pine">{item.title}</dt>
          <dd className="mt-1 max-w-[62ch] leading-relaxed">{item.body}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function HomePage() {
  return (
    <>
      <header className="bg-sand">
        <div className="page flex items-center justify-between gap-2 py-4">
          <Wordmark />
          <nav aria-label="Main" className="flex items-center gap-7 font-medium">
            <a className="hidden underline-offset-4 hover:text-brand hover:underline md:inline" href="#how-it-works">How it works</a>
            <a className="hidden underline-offset-4 hover:text-brand hover:underline lg:inline" href="#chatgpt">HireSignal or ChatGPT?</a>
            <a className="hidden underline-offset-4 hover:text-brand hover:underline md:inline" href="#pricing">Pricing</a>
            <Link className="btn whitespace-nowrap max-[359px]:px-2.5 max-[359px]:text-[0.9375rem]" href="/upload">Rank resumes</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="overflow-hidden bg-sand">
          <div className="page grid grid-cols-1 gap-9 pb-14 pt-8 md:pb-20 md:pt-14 lg:grid-cols-[1fr_1.08fr] lg:items-center lg:gap-14">
            <div>
              <h1 className="text-[2.75rem] font-extrabold leading-[1.01] tracking-[-0.025em] text-pine md:text-[4.25rem]">
                Know which resumes to read first.
              </h1>
              <p className="mt-5 max-w-[31ch] text-[1.1875rem] leading-normal md:text-[1.3125rem]">
                Add a job description and up to 500 resumes. Get them ranked, with the reason behind every score.
              </p>
              <Link href="/upload" className="btn mt-7 min-h-[3.25rem] px-6 text-lg">Rank your resumes</Link>
              <p className="mt-4 text-muted">Free, with no account needed.</p>
            </div>

            <div className="relative rounded-[22px] bg-pine p-4 md:min-h-[36.875rem] md:p-8 md:pt-9">
              <div className="rounded-md bg-white p-5 pb-20 text-[0.9063rem] leading-normal md:w-[78%] md:p-7 md:pb-44">
                <p className="text-[1.4375rem] font-bold text-pine">Dana Example</p>
                <p>Senior Product Manager</p>
                <p className="mt-4 font-bold text-pine">Northwind, 2019 to 2025</p>
                <p className="mt-1">Raised checkout completion from 71% to 79% in nine months across 4 markets.</p>
                <p className="mt-1">
                  <mark className="marked">Led a team of 6 engineers and 2 designers</mark> on card and wallet payments.
                </p>
              </div>
              <div className="relative mx-1.5 -mt-14 rounded-xl bg-white px-5 pb-1.5 pt-4 shadow-[0_10px_30px_rgba(6,37,30,0.33)] md:absolute md:-right-1 md:bottom-8 md:m-0 md:w-[76%] xl:-right-6">
                <div className="flex items-baseline justify-between gap-3 pb-3">
                  <p className="font-bold text-pine">Senior Product Manager</p>
                  <p className="shrink-0 text-sm text-muted">Sample data</p>
                </div>
                <ol>
                  {SAMPLE.map((c) => (
                    <li key={c.name} className="flex items-center gap-3 border-t border-rule py-3">
                      <span aria-hidden="true" className={`grid h-[2.625rem] w-[2.625rem] shrink-0 place-items-center rounded-full text-[0.9375rem] font-bold ${c.avatar}`}>{c.initials}</span>
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block font-bold">{c.name}</span>
                        <span className="text-sm text-muted">{c.note}</span>
                      </span>
                      <span className={`pill tabular-nums ${c.pill}`}>{c.fit} of 100</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="page py-14 md:py-[5.5rem]">
          <h2 className="heading">From a full inbox to a reading order</h2>
          <ol className="mt-8 grid gap-5 md:mt-10 lg:grid-cols-[1.15fr_1fr_1fr]">
            <Step title="Paste the job" body="Use the advert or your own notes." tone="bg-sand">
              <p className="font-bold text-pine">Senior Product Manager, Payments</p>
              <p className="mt-1">5+ years in product management, card payments, strong SQL, leading a cross-functional team, experiment design.</p>
            </Step>
            <Step title="Add the resumes" body="We tell you if one can't be read." tone="bg-peach">
              <ul className="space-y-3">
                {FILES.map((f) => (
                  <li key={f.name} className="flex items-center justify-between gap-3">
                    {f.name}
                    <span className={`pill ${f.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{f.status}</span>
                  </li>
                ))}
              </ul>
            </Step>
            <Step title="Read the best first" body="Open anyone to see why." tone="bg-mint">
              <ul className="space-y-3">
                {SAMPLE.map((c) => (
                  <li key={c.name}>
                    <span className="flex justify-between font-bold">{c.name}<span className="tabular-nums">{c.fit}/100</span></span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-sand-dark">
                      <span className={`block h-full rounded-full ${c.bar}`} style={{ width: `${c.fit}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </Step>
          </ol>
        </section>

        <section className="bg-mint py-14 md:py-20">
          <div className="page">
            <h2 className="heading">Every score shows its working</h2>
            <dl className="mt-8 grid divide-y divide-rule overflow-hidden rounded-2xl bg-white lg:grid-cols-[0.8fr_1.5fr_0.9fr] lg:divide-x lg:divide-y-0">
              <div className="p-6 md:p-8">
                <dt className="font-semibold text-muted">The job asks for</dt>
                <dd className="subheading mt-2">Leading a cross-functional team</dd>
              </div>
              <div className="p-6 md:p-8">
                <dt className="font-semibold text-muted">The resume says</dt>
                <dd className="mt-2 pr-2 text-[1.4375rem] font-medium leading-normal md:text-[1.625rem]">
                  <mark className="marked">Led a team of 6 engineers and 2 designers on card and wallet payments.</mark>
                </dd>
              </div>
              <div className="p-6 md:p-8">
                <dt className="font-semibold text-muted">The score</dt>
                <dd className="mt-2">
                  <span className="text-[2.75rem] font-extrabold leading-none text-brand">4</span>{" "}
                  <span className="text-[1.375rem] font-semibold text-muted">of 5</span>
                  <span className="mt-1 block">Scope and seniority</span>
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-muted">Sample data. We only highlight words that are really in the resume.</p>
          </div>
        </section>

        <section id="chatgpt" className="bg-pine py-14 text-mint md:py-20">
          <div className="page">
            <h2 className="heading !text-white">Should you just use ChatGPT?</h2>
            <p className="mt-3 max-w-[58ch] text-[1.1875rem] leading-normal">
              For one or two resumes, it&apos;s a good choice. HireSignal is for ranking a whole batch against the same checklist.
            </p>
            <table className="mt-8 block w-full text-left md:table">
              <thead className="sr-only md:not-sr-only md:table-header-group">
                <tr>
                  <th scope="col" className="w-1/5"><span className="sr-only">Topic</span></th>
                  <th scope="col" className="w-2/5 px-5 py-4 text-xl font-bold text-white">ChatGPT</th>
                  <th scope="col" className="bg-pine-light px-5 py-4 text-xl font-bold text-white">HireSignal</th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group">
                {COMPARISON.map((r) => (
                  <tr key={r.topic} className="block border-t border-pine-line py-4 align-top md:table-row md:py-0">
                    <th scope="row" className="block pb-1 font-bold text-white md:table-cell md:py-4 md:pr-5">{r.topic}</th>
                    <td className="block py-1 md:table-cell md:px-5 md:py-4">
                      <span className="font-bold text-white md:hidden">ChatGPT: </span>{r.chatgpt}
                    </td>
                    <td className="block py-1 md:table-cell md:bg-pine-light md:px-5 md:py-4">
                      <span className="font-bold text-white md:hidden">HireSignal: </span>{r.hiresignal}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="page grid gap-7 py-14 md:grid-cols-[0.85fr_1.3fr] md:gap-16 md:py-[5.5rem]">
          <div>
            <h2 className="heading">What happens to resumes you upload</h2>
            <p className="mt-4 text-muted">
              Only upload resumes you&apos;re allowed to share this way.{" "}
              <Link className="link" href="/privacy">Read the privacy policy</Link>
            </p>
          </div>
          <List items={HANDLING} />
        </section>

        <section className="bg-sand py-14 md:py-20">
          <div className="page grid gap-7 md:grid-cols-[0.85fr_1.3fr] md:gap-16">
            <div>
              <h2 className="heading">Questions</h2>
              <p className="mt-4 text-muted">
                Can&apos;t find your answer? Email <ContactEmail />
              </p>
            </div>
            <List items={FAQ.map((f) => ({ title: f.question, body: f.answer }))} />
          </div>
        </section>

        <section id="pricing" className="page py-14 md:py-[5.5rem]">
          <div className="flex flex-col items-start gap-7 rounded-[22px] bg-peach px-6 py-8 md:flex-row md:items-center md:justify-between md:px-14 md:py-12">
            <div>
              <h2 className="text-[1.625rem] font-bold text-pine">Pricing</h2>
              <p className="text-[4.5rem] font-extrabold leading-none tracking-[-0.04em] text-pine md:text-[5.25rem]">Free</p>
              <p className="mt-3 text-[1.1875rem]">There is no paid plan. No card, no account.</p>
            </div>
            <Link href="/upload" className="btn min-h-[3.25rem] px-6 text-lg">Rank your resumes</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
