/**
 * Hides who the candidate is before the AI reads the resume, so a name can't change a score.
 * This works by pattern, so it can miss a detail that is written in an unusual way.
 */

/** Words that show a line is a heading, job title or place of work rather than a person's name. */
const NOT_A_NAME = new Set(
  `resume cv curriculum vitae profile summary objective about contact details personal information experience education skills
  work employment history professional career page confidential references projects certifications languages
  senior junior lead head chief principal staff associate assistant deputy vice president director manager management
  engineer engineering developer development designer design analyst analytics architect consultant specialist coordinator
  administrator administration officer executive representative supervisor technician scientist researcher teacher nurse
  doctor accountant accounting lawyer attorney writer editor marketing sales product project program programme software
  hardware data business customer service support operations operational finance financial human resources recruiter
  recruitment talent full stack front back end frontend backend web mobile cloud devops security network systems system
  quality assurance test tester intern trainee graduate student freelance owner founder cofounder university college
  school institute academy company limited ltd inc llc corp group bank hospital and of the for in at with to a an
  java javascript typescript python react angular node sql aws azure google microsoft excel linux salesforce sap
  registered certified chartered mechanical electrical civil chemical digital content social media technical technology
  information creative general regional national international new north south east west san los saint city state`.split(/\s+/)
);
/** Two-letter names that are also everyday words. */
const SHORT_WORDS = new Set("an as at be by do go he if in is it me my no of on or so to up us we".split(" "));

const wordsOf = (text: string) => text.toLowerCase().match(/\p{L}[\p{L}\p{M}'’]*/gu) ?? [];
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The candidate's name, looked for in the first lines and checked against the file name and email. */
function findName(text: string, filename: string): string | null {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8);
  const labelled = lines.map((l) => l.match(/^(?:full |candidate )?name\s*[:–-]\s*([^|•·,;]+)/i)?.[1]).find(Boolean);
  if (labelled) return labelled.trim();

  const email = text.match(/([\w.+-]+)@[\w-]+\.\w/)?.[1].toLowerCase() ?? "";
  const fileWords = new Set(wordsOf(filename.replace(/\.[a-z0-9]+$/i, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\d-]+/g, " ")));
  const looksLikeName = (part: string) => {
    const words = part.split(/\s+/);
    return words.length <= 5 && words.every((w) => /^[\p{L}\p{M}'’.-]+$/u.test(w)) && !wordsOf(part).some((w) => NOT_A_NAME.has(w));
  };
  for (const [i, line] of lines.entries()) {
    const part = line
      .split(/[|•·,;:\t([]|\s[–—-]\s|\s{3,}|\S+@|https?:|\+?\d/)[0]
      .replace(/^(?:mr|mrs|ms|miss|mx|dr|prof)\.?\s+/i, "")
      .trim();
    if (!part || !looksLikeName(part)) continue;
    const confirmed = wordsOf(part).some((w) => w.length > 1 && (fileWords.has(w) || (w.length > 2 && email.includes(w))));
    const words = part.split(/\s+/);
    // With nothing to confirm it, trust only the very top of the page.
    const atTop = i < 2 && words.length >= 2 && words.every((w) => /^[\p{Lu}\p{Lo}]/u.test(w));
    if (confirmed || atTop) return part;
  }
  return null;
}

function hideName(text: string, name: string): string {
  const edge = (pattern: string, flags: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${pattern})(?![\\p{L}\\p{M}])`, flags);
  const parts = name.split(/\s+/);
  let result = text.replace(edge(parts.map(escapeRegExp).join("\\s+"), "giu"), "[name]");
  for (const part of parts) {
    const word = part.replace(/^[.'’-]+|[.'’-]+$/g, "");
    if (word.length < 2 || SHORT_WORDS.has(word.toLowerCase())) continue;
    const title = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    const forms = [...new Set([word.charAt(0).toUpperCase() + word.slice(1), title, word.toUpperCase()])].map(escapeRegExp);
    // "May 2020" is a date even when the candidate is called May.
    result = result.replace(edge(`(?:${forms.join("|")})(?!\\s+\\d)`, "gu"), "[name]");
  }
  return result.replace(/\[name\](?:[\s.]+(?:\p{Lu}\.\s*)?\[name\])+/gu, "[name]");
}

const PERSONAL_LABEL =
  /(^|[|•;,]\s*)(?:date of birth|birth ?date|d\.?o\.?b\.?|age|gender|sex|marital status|nationality|religion|caste|(?:father|mother|husband|spouse)(?:['’]?s)?(?: name)?|(?:home |permanent |current |present |residential |mailing |postal )?address|passport(?: (?:no\.?|number))?)\s*[:–]\s*[^|•;\n]+/gim;
const STREET =
  /\b\d{1,5}[A-Za-z]?,?[ ]+(?:\p{Lu}[\p{L}.'’]*[ ]+){1,4}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Close|Way|Place|Terrace|Nagar)\b[^|•\n]*/gu;
const LINK = /(?:https?:\/\/|www\.)\S+|\b(?:[\w-]+\.)?(?:linkedin|github|gitlab|twitter|x|facebook|instagram|behance|dribbble|medium)\.com\/\S*/gi;

function hidePhone(match: string): string {
  const groups = match.match(/\d+/g) ?? [];
  const digits = groups.join("").length;
  const years = groups.filter((g) => /^(?:19|20)\d\d$/.test(g)).length;
  return digits >= 9 && digits <= 15 && years < 2 ? "[phone]" : match;
}

export function hidePersonalDetails(text: string, filename: string): string {
  const name = findName(text, filename);
  const hidden = text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]")
    .replace(LINK, "[link]")
    .replace(PERSONAL_LABEL, "$1[personal detail]")
    .replace(STREET, "[address]")
    .replace(/(?<![\w.]|[$€£₹][\d ,.]*)\+?\(?\d[\d ().-]{7,}\d(?!\w)/g, hidePhone)
    .replace(/\(?\b(?:she\/her|he\/him|they\/them)(?:\/\w+)?\b\)?/gi, "");
  return name ? hideName(hidden, name) : hidden;
}
