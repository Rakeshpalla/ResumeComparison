"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Analytics as VercelAnalytics } from "@vercel/analytics/react";
import { CONSENT_CHANGED, GA_ID, readConsent, removeGoogleCookies, saveConsent, withoutBatchId } from "../lib/consent";

function startGoogleAnalytics(id: string) {
  if (window.gtag) return;
  const w = window as Window & { dataLayer?: unknown[] };
  const queue = (w.dataLayer = w.dataLayer || []);
  window.gtag = function gtag() {
    // Google's script reads the arguments object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    queue.push(arguments);
  };
  window.gtag("js", new Date());
  describePage();
  window.gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(script);
}

function describePage() {
  window.gtag?.("set", {
    page_location: withoutBatchId(window.location.href),
    page_referrer: withoutBatchId(document.referrer)
  });
}

/** Counts visits. Google Analytics starts only after the visitor agrees. */
export function Analytics() {
  const pathname = usePathname();
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!GA_ID) return;
    const id = GA_ID;
    const update = () => {
      const choice = readConsent();
      setAsking(choice === null);
      if (choice === "yes") startGoogleAnalytics(id);
      else removeGoogleCookies(); // Earlier versions set these without asking.
    };
    update();
    window.addEventListener(CONSENT_CHANGED, update);
    return () => window.removeEventListener(CONSENT_CHANGED, update);
  }, []);

  useEffect(describePage, [pathname]);

  return (
    <>
      <VercelAnalytics beforeSend={(event) => ({ ...event, url: withoutBatchId(event.url) })} />
      {asking && (
        <section
          aria-label="Visitor statistics"
          className="sticky bottom-0 z-40 border-t-[3px] border-brand bg-mint text-ink"
        >
          <div className="page flex flex-col gap-4 py-4 md:flex-row md:items-center md:justify-between md:gap-10">
            <p className="max-w-[72ch]">
              <strong className="font-bold text-pine">Can we count your visit?</strong> We&apos;d like to use Google
              Analytics cookies to see which pages people use. Your resumes and results are never sent to it.{" "}
              <a className="link" href="/privacy#cookies-and-visitor-statistics">Details</a>
            </p>
            <div className="flex shrink-0 gap-3">
              <button type="button" className="btn-quiet flex-1 whitespace-nowrap" onClick={() => saveConsent("no")}>
                No thanks
              </button>
              <button type="button" className="btn-quiet flex-1 whitespace-nowrap" onClick={() => saveConsent("yes")}>
                Allow
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
