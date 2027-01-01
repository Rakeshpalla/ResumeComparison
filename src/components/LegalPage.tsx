import type { ReactNode } from "react";

type Section = { title: string; body: ReactNode };
const anchor = (title: string) => title.toLowerCase().replace(/[^a-z]+/g, "-");

export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: Section[] }) {
  return (
    <>
      <div className="bg-sand py-10 md:py-14">
        <div className="page">
          <h1 className="title">{title}</h1>
          <p className="mt-2 text-muted">Last updated: {updated}</p>
        </div>
      </div>
      <div className="page grid gap-9 py-10 md:grid-cols-[15.625rem_1fr] md:gap-16 md:py-14">
        <nav aria-label="On this page" className="self-start md:sticky md:top-6">
          <ul className="border-t border-rule">
            {sections.map((s) => (
              <li key={s.title} className="border-b border-rule">
                <a href={`#${anchor(s.title)}`} className="block py-2.5 font-medium text-ink hover:text-brand hover:underline">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className="max-w-[68ch] space-y-9 text-lg leading-relaxed">
          {sections.map((s, i) => (
            <section key={s.title} id={anchor(s.title)} className="scroll-mt-6">
              <h2 className="text-2xl font-bold tracking-[-0.015em] text-pine">
                {i + 1}. {s.title}
              </h2>
              <p className="mt-2">{s.body}</p>
            </section>
          ))}
        </article>
      </div>
    </>
  );
}
