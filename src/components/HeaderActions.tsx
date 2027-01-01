"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

function clearClientState() {
  try {
    window.localStorage.clear();
    window.sessionStorage.clear();
  } catch {
    // Storage can be blocked; signing out still works.
  }
}

export function HeaderActions() {
  const pathname = usePathname() ?? "";
  const [busy, setBusy] = useState(false);
  const requireLogin = process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true";

  return (
    <nav aria-label="Main" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.9375rem]">
      {!pathname.startsWith("/upload") && (
        <Link className="py-2 font-medium text-ink underline-offset-4 hover:text-brand hover:underline" href="/upload">
          New batch
        </Link>
      )}
      <Link className="py-2 font-medium text-ink underline-offset-4 hover:text-brand hover:underline" href="/feedback">
        Feedback
      </Link>
      <button
        type="button"
        className="py-2 font-medium text-ink underline-offset-4 hover:text-brand hover:underline"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          clearClientState();
          window.location.href = "/api/auth/logout";
        }}
      >
        {requireLogin ? (busy ? "Signing out" : "Sign out") : busy ? "Resetting" : "Reset session"}
      </button>
    </nav>
  );
}
