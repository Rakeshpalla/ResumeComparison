"use client";

import { useEffect, useState } from "react";
import { CONSENT_CHANGED, GA_ID, readConsent, saveConsent, type Consent } from "../lib/consent";

/** Shown in the privacy policy, so the choice is as easy to change as it was to make. */
export function ConsentChoice() {
  const [choice, setChoice] = useState<Consent | null>(null);

  useEffect(() => {
    const update = () => setChoice(readConsent());
    update();
    window.addEventListener(CONSENT_CHANGED, update);
    return () => window.removeEventListener(CONSENT_CHANGED, update);
  }, []);

  if (!GA_ID) return null;
  const on = choice === "yes";
  return (
    <span className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-mint-light px-5 py-4">
      <span role="status">
        Google Analytics is <strong className="font-bold text-pine">{on ? "on" : "off"}</strong> in this browser.
      </span>
      <button type="button" className="btn-quiet text-base" onClick={() => saveConsent(on ? "no" : "yes")}>
        {on ? "Turn it off" : "Turn it on"}
      </button>
    </span>
  );
}
