/** The visitor's choice about Google Analytics, kept in their browser. */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID;
export const CONSENT_CHANGED = "analytics-consent-changed";
const KEY = "analyticsConsent";

export type Consent = "yes" | "no";
// Used when the browser blocks storage, so the question isn't repeated on every click.
let remembered: Consent | null = null;

export function readConsent(): Consent | null {
  try {
    const stored = window.localStorage.getItem(KEY);
    return stored === "yes" || stored === "no" ? stored : remembered;
  } catch {
    return remembered;
  }
}

export function saveConsent(choice: Consent) {
  const wasOn = Boolean(window.gtag);
  remembered = choice;
  try {
    window.localStorage.setItem(KEY, choice);
  } catch {
    // Storage is blocked; the choice lasts until the page is closed.
  }
  if (choice === "no") {
    removeGoogleCookies();
    // Google's script can't be unloaded, so start the page again without it.
    if (wasOn) return window.location.reload();
  }
  window.dispatchEvent(new Event(CONSENT_CHANGED));
}

export function removeGoogleCookies() {
  const host = window.location.hostname;
  const domains = ["", ...host.split(".").map((_, i, parts) => `; domain=.${parts.slice(i).join(".")}`)];
  for (const cookie of document.cookie.split("; ")) {
    const name = cookie.split("=")[0];
    if (!name.startsWith("_ga")) continue;
    for (const domain of domains) document.cookie = `${name}=; max-age=0; path=/${domain}`;
  }
}

/** Results links contain a private batch ID. Leave it out of visitor statistics. */
export function withoutBatchId(url: string) {
  return url.replace(/\/compare\/[^/?#]+/, "/compare/results");
}
