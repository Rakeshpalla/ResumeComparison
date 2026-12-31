"use client";

import { useEffect, useState } from "react";
import { buildShareUrls, canUseNativeShare, nativeShare, copyToClipboard } from "../lib/share-utils";
import { getBaseUrl } from "../lib/metadata";

const title = "HireSignal: rank resumes against a job description";
const text = "HireSignal ranks a batch of resumes against a job description and shows the reasons.";

/** Always shares the homepage: results pages are private to the person who uploaded the resumes. */
export function SocialShare() {
  const [url, setUrl] = useState(getBaseUrl());
  const [copied, setCopied] = useState(false);
  const [useNative, setUseNative] = useState(false);
  const urls = buildShareUrls({ url, title, text });

  useEffect(() => {
    setUrl(window.location.origin);
    setUseNative(canUseNativeShare());
  }, []);

  async function copy() {
    if (!(await copyToClipboard(url))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const links = [
    { label: "X", href: urls.twitter, aria: "Share on X (Twitter)" },
    { label: "LinkedIn", href: urls.linkedin, aria: "Share on LinkedIn" },
    { label: "Facebook", href: urls.facebook, aria: "Share on Facebook" },
    { label: "WhatsApp", href: urls.whatsapp, aria: "Share on WhatsApp" }
  ];

  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-3">
      <span>Share HireSignal:</span>
      {useNative && (
        <button type="button" className="link" onClick={() => nativeShare({ url, title, text })}>
          Share
        </button>
      )}
      {links.map((l) => (
        <a key={l.label} className="link" href={l.href} target="_blank" rel="noopener noreferrer" aria-label={l.aria}>
          {l.label}
        </a>
      ))}
      <a className="link" href={urls.email} aria-label="Share by email">
        Email
      </a>
      <button type="button" className="link" onClick={copy}>
        <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      </button>
    </div>
  );
}
