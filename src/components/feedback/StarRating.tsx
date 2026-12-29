"use client";

import { useState } from "react";

/**
 * Clickable 1–5 star rating. Highlights on hover and selection.
 */
export function StarRating({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const display = hover ?? value;

  return (
    <div className="flex gap-1" role="group" aria-label="Rate 1 to 5 stars">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={disabled}
          className="h-11 w-11 rounded disabled:opacity-60 disabled:pointer-events-none"
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(null)}
          onClick={() => onChange(star)}
          aria-label={`${star} star${star > 1 ? "s" : ""}`}
          aria-pressed={value === star}
        >
          <span
            className={`text-4xl leading-none ${
              star <= display
                ? "text-[#B56A00]"
                : "text-[#8A8374]"
            }`}
          >
            ★
          </span>
        </button>
      ))}
    </div>
  );
}
