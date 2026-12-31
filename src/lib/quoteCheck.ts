/** Ignore differences that don't change the words: case, spacing, quote marks and dashes. */
function comparable(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d"]/g, "")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True only when the quote appears word for word in the resume. The AI sometimes joins or shortens
 * lines, and those must never be shown as something the candidate wrote.
 */
export function isInResume(quote: string, resumeText: string): boolean {
  const q = comparable(quote).replace(/^[-\u2022*\s]+|[\s.,;:]+$/g, "");
  if (q.split(" ").length < 3) return false; // "none", "N/A" and single words prove nothing
  const text = comparable(resumeText);
  const isWordChar = (c: string | undefined) => c !== undefined && /[a-z0-9]/.test(c);
  for (let at = text.indexOf(q); at !== -1; at = text.indexOf(q, at + 1)) {
    if (!isWordChar(text[at - 1]) && !isWordChar(text[at + q.length])) return true;
  }
  return false;
}
