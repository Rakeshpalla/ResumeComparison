import Link from "next/link";

/** The mark is a ranked list with its first line highlighted. */
export function Wordmark({ onDark = false }: { onDark?: boolean }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 text-[1.4375rem] font-extrabold tracking-[-0.03em] ${onDark ? "text-white" : "text-pine"}`}>
      <svg viewBox="0 0 30 30" className="h-[1.875rem] w-[1.875rem]" aria-hidden="true">
        <rect width="30" height="30" rx="8" fill={onDark ? "#174A3F" : "#0E3B32"} />
        <rect x="7" y="7" width="16" height="4.5" rx="2" fill="#FFE27A" />
        <rect x="7" y="13.5" width="12" height="3" rx="1.5" fill="#DCEFE6" />
        <rect x="7" y="19" width="8" height="3" rx="1.5" fill="#F2664B" />
      </svg>
      HireSignal
    </Link>
  );
}
