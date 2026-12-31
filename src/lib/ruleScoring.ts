/**
 * Rule-based resume scoring, used when AI scoring is unavailable. No AI, no network, same answer every time.
 *
 * It works the way requirement-based screening tools do:
 *  1. Split the job description into requirements: must-haves, duties and nice-to-haves.
 *  2. Split the resume into jobs (with dates), skills, education and certifications.
 *  3. Credit each requirement by where the proof is. Work history counts most. A skills list on its own
 *     counts little, and only as far as the person's relevant experience backs it up.
 *  4. Count years in relevant jobs only, and compare them with the years asked for.
 */
import { RELATED_SKILLS, SKILLS } from "./skillLexicon";

type Skill = (typeof SKILLS)[number];

const GENERIC = new Set(
  (
    "a about across active add advanced after all also am an and any are around as at background be been being best both bring but by can " +
    "candidate career close clear closely collaborate comfort comfortable communicate communication company complete coordinate core culture current daily " +
    "day deliver demonstrated develop developing develops do drive during each effective ensure environment equivalent etc every excellent " +
    "experience experienced expert familiar familiarity fast field for from full generally good great group grow growing growth had hands-on has have help high " +
    "hire hiring how ideal ideally if improve in include including independently industry into is it its job join keep key know knowledge least " +
    "level like looking maintain make manage management manager many minimum more most must need nice no not of off office on one or " +
    "organization other our out over own part partner people per plus position practice preferred problem problems process processes professional " +
    "proficiency proficient proven provide providing related relevant report reporting required requirement requirements responsibilities responsible role seeking " +
    "senior several similar skill skilled skills small so solid some strong such support supporting take team teams that the their them these they this " +
    "those through time to together tool tools track record two three four five under understanding up us use using valid various very want " +
    "way we well what when where which while who will with within work working works would year years you your lead leads leading weekly monthly quarterly " +
    "annual annually ability able new meet member members person status state ensure run large medium mid-sized business customer customers client clients " +
    "bachelor bachelors master masters degree diploma university college education license licence certification certifications certified"
  ).split(" ")
);

/** Short or everyday words that name a skill only when capitalised ("Go", "AP", "ADA"). */
const NEEDS_CAPITAL = new Set(["go", "ai", "ar", "ap", "ada", "ml", "rn", "ts", "js", "sage", "epic", "node", "workday", "rust", "swift", "spark", "vat"]);

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function termRegex(term: string): RegExp {
  const plural = /[a-z]{3}$/.test(term) && !term.endsWith("s") ? "s?" : "";
  if (NEEDS_CAPITAL.has(term)) {
    const forms = [term.toUpperCase(), term[0].toUpperCase() + term.slice(1)].map(escapeRegex).join("|");
    // "AI-powered" is about AI, but "Go-live" and "Go to" are not about the Go language.
    return new RegExp(`(?<![A-Za-z0-9])(?:${forms})(?![A-Za-z0-9]${term === "go" ? "|-[a-z]| to " : ""})`);
  }
  return new RegExp(`(?<![a-z0-9])${escapeRegex(term).replace(/ /g, "[\\s-]+")}${plural}(?![a-z0-9+#])`, "i");
}

const MATCHERS = SKILLS.map((skill) => ({
  skill,
  // One pattern for ordinary terms, and separate case-sensitive ones for the ambiguous terms.
  any: skill.terms.filter((t) => !NEEDS_CAPITAL.has(t)).map(termRegex),
  capital: skill.terms.filter((t) => NEEDS_CAPITAL.has(t)).map(termRegex)
})).map(({ skill, any, capital }) => ({
  skill,
  patterns: [...(any.length ? [new RegExp(any.map((r) => r.source).join("|"), "i")] : []), ...capital]
}));

const firstWords = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** Skills by the first word of each term, so only skills that could match are checked. This is much faster. */
const BY_FIRST_WORD = new Map<string, Set<number>>();
MATCHERS.forEach(({ skill }, i) => {
  for (const term of skill.terms) {
    const [word = term] = firstWords(term);
    for (const form of [word, `${word}s`]) BY_FIRST_WORD.set(form, (BY_FIRST_WORD.get(form) ?? new Set()).add(i));
  }
});

function skillsIn(text: string): Map<string, { skill: Skill; term: string }> {
  const found = new Map<string, { skill: Skill; term: string }>();
  const possible = new Set<number>();
  for (const word of new Set(firstWords(text))) BY_FIRST_WORD.get(word)?.forEach((i) => possible.add(i));
  for (const i of [...possible].sort((a, b) => a - b)) {
    const { skill, patterns } = MATCHERS[i];
    for (const p of patterns) {
      const m = p.exec(text);
      if (m) {
        found.set(skill.name, { skill, term: m[0] });
        break;
      }
    }
  }
  return found;
}

/** Reduce a word to a rough root, so "titrating" matches "titration" and "managed" matches "manages". */
function stem(word: string): string {
  let w = word;
  for (const end of ["ations", "ation", "ating", "ated", "ates", "ments", "ment", "ings", "ing", "ions", "ion", "ies", "ers", "ed", "es", "er", "s", "y", "e"]) {
    if (w.endsWith(end) && w.length - end.length >= 4) {
      w = w.slice(0, -end.length);
      break;
    }
  }
  return w;
}

function contentStems(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z][a-z0-9+#-]{2,}/g) ?? [];
  return new Set(words.filter((w) => !GENERIC.has(w)).map(stem));
}

// ---------------------------------------------------------------- Job description

type Kind = "must" | "duty" | "nice" | "intro";
const KIND_WEIGHT: Record<Kind, number> = { must: 3, duty: 1.2, nice: 0.6, intro: 0.4 };

export type Requirement = {
  text: string;
  kind: Kind;
  skills: { skill: Skill; term: string }[];
  /** "Go, Java or Python": one of them is enough. */
  anyOne: boolean;
  stems: Set<string>;
  /** Found in the introduction, which counts for little when there is a proper list of must-haves. */
  fromIntro: boolean;
};

export type JobSpec = {
  title: string;
  titleSkills: Set<string>;
  titleStems: Set<string>;
  years: number;
  requirements: Requirement[];
};

const NICE = /nice[\s-]to[\s-]have|bonus|preferred|desirable|advantage|\ba plus\b|ideally|good to have|extra credit|would be great|helpful|not required|stand out/i;
const MUST = /must|require|\bneed\b|you('ll)? (will )?(bring|have)|qualif|essential|looking for|about you|who you are|your (background|profile|experience)|minimum/i;
const DUTY = /you('ll| will) (do|own|be doing|work)|responsib|duties|the (role|job|work)\b|day[\s-]to[\s-]day|about the role|key tasks|accountab/i;
const SKIP = /benefits|we offer|what we offer|perks|how to apply|to apply|equal opportunity|salary|compensation range|about us|why join|pay range/i;

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

function yearsAskedFor(text: string): number | null {
  const re = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:\+|plus|or more)?(?:\s*(?:-|–|to)\s*\d{1,2})?\s*(?:\+\s*)?(?:years|yrs)/gi;
  const values = [...text.matchAll(re)].map((m) => NUMBER_WORDS[m[1].toLowerCase()] ?? Number(m[1])).filter((n) => n > 0 && n <= 20);
  return values.length ? Math.max(...values) : null;
}

const isHeading = (line: string) => line.split(/\s+/).length <= 7 && !/[.;,]$/.test(line) && !/^[-•*▪·]/.test(line);

/** The words before the first separator, without the employer, place or working pattern. */
const cleanTitle = (line: string) =>
  line.replace(/^(job title|position|title|role|hiring|we are hiring|now hiring)\s*[:\-–]\s*/i, "").split(/\s[-–—|]\s|[|,(:]/)[0].trim();

export function parseJob(jobText: string): JobSpec {
  const lines = jobText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const first = lines[0] ?? "";
  const named = /(?:hiring|looking for|seeking|need|recruiting)\s+(?:an?\s+|our\s+)?(?:experienced\s+|skilled\s+)?([^.,;]{4,60}?)(?=\s+(?:for|to|with|who|in|at|on)\b|[.,;]|$)/i.exec(jobText);
  const title = first.split(/\s+/).length <= 14 && !/[.]$/.test(first) ? cleanTitle(first) : named ? named[1] : first.split(/[.,;]/)[0].slice(0, 60);

  let kind: Kind | "skip" = "intro";
  let hasMustSection = false;
  const requirements: Requirement[] = [];
  lines.forEach((line, index) => {
    if (index === 0 && lines.length > 1 && isHeading(line.replace(/,/g, " "))) return;
    let body = line;
    const label = /^([^:]{3,45}):\s*(.*)$/.exec(line);
    const heading = label ? label[1] : isHeading(line) ? line : null;
    if (heading && !/^[-•*▪·]/.test(line)) {
      const next = SKIP.test(heading) ? "skip" : NICE.test(heading) ? "nice" : MUST.test(heading) ? "must" : DUTY.test(heading) ? "duty" : null;
      if (next) {
        kind = next;
        if (next === "must") hasMustSection = true;
        body = label ? label[2] : "";
      } else if (!label && kind === "intro" && lines.length > 6) {
        return;
      }
    }
    if (!body || kind === "skip") return;
    // A bullet is one requirement. A paragraph holds one per sentence.
    for (const sentence of body.replace(/^[-•*▪·\s]+/, "").split(/(?<=[a-z0-9)][.;])\s+(?=[A-Z])/)) {
      let k: Kind = kind;
      if (NICE.test(sentence) && !/\(.*preferred.*\)/i.test(sentence)) k = "nice";
      else if (kind === "intro" && MUST.test(sentence)) k = "must";
      else if (kind === "intro" && DUTY.test(sentence)) k = "duty";
      const fromIntro = kind === "intro" && k === "must";
      // "We are hiring" is about the advert, not a skill.
      const skills = [...skillsIn(sentence.replace(/\b(we|we're|we’re|is|are|now)\s+(are\s+)?hiring\b/gi, " ")).values()];
      const stems = contentStems(sentence);
      if (skills.length === 0 && stems.size === 0) continue;
      requirements.push({ text: sentence.replace(/[.;]$/, ""), kind: k, skills, stems, anyOne: /\bor\b/i.test(sentence) && skills.length > 1, fromIntro });
    }
  });

  if (hasMustSection) requirements.forEach((r) => r.fromIntro && (r.kind = "intro"));
  // A short or unlabelled job description: treat everything in it as required.
  if (!requirements.some((r) => r.kind === "must")) requirements.forEach((r) => r.kind !== "nice" && (r.kind = "must"));
  // The introduction mostly describes the employer. Use it only when there is little else.
  const useful = requirements.filter((r) => r.kind !== "intro");
  const mustText = requirements.filter((r) => r.kind === "must").map((r) => r.text).join("\n");
  const years = yearsAskedFor(mustText) ?? (/\b(junior|graduate|entry[\s-]level|trainee|intern)\b/i.test(title) ? 1 : /\b(senior|lead|principal|head|director|staff)\b/i.test(title) ? 5 : 3);
  return {
    title,
    titleSkills: new Set(skillsIn(title).keys()),
    titleStems: contentStems(title),
    years,
    requirements: useful.length >= 3 ? useful : requirements
  };
}

// ---------------------------------------------------------------- Resume

type Section = "top" | "experience" | "skills" | "education" | "certifications" | "projects";
type Job = { header: string; start: number; end: number; lines: string[]; casual: boolean };
export type ParsedResume = { sections: Set<Section>; jobs: Job[]; text: Record<Section, string[]>; full: string };

const SECTION_NAMES: [Section, RegExp][] = [
  ["certifications", /^(licen[sc]es?|certificat\w*|credentials|accreditations?|professional (qualifications|registrations?))\b/i],
  ["skills", /^((technical|core|key|professional|relevant|other|additional)\s+)*(skills|competenc\w+|expertise|tools|technolog\w+|proficienc\w+|toolkit|software|systems|areas of expertise|strengths)\b/i],
  ["experience", /^((professional|work|relevant|employment|career|clinical|industry|other|additional|selected)\s+)*(experience|history|employment|background|positions|roles)\b/i],
  ["education", /^(education|academic|qualifications|training|studies|coursework)\b/i],
  ["projects", /^((selected|personal|key|academic|side)\s+)*projects\b/i],
  ["top", /^((professional|career|personal|executive)\s+)*(summary|profile|objective|statement|about( me)?|overview|introduction)\b/i]
];

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DATE = String.raw`(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+|(?:0?[1-9]|1[0-2])\s?[/.]\s?|(?:spring|summer|autumn|fall|winter)\s+)?(?:19|20)\d{2}|(?:19|20)\d{2}[-/.](?:0[1-9]|1[0-2])|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s?['’]\d{2})`;
const RANGE = new RegExp(`(${DATE})\\s*(?:-|–|—|to|until|through)\\s*(${DATE}|present|current|now|today|date|ongoing)`, "i");

/** A date as a number of months, or null. A bare year starts in January and ends in December. */
function toMonths(text: string, isEnd: boolean, now: number): number | null {
  const t = text.toLowerCase();
  if (/present|current|now|today|date|ongoing/.test(t)) return now;
  const short = /['’](\d{2})/.exec(t);
  const year = Number(/(19|20)\d{2}/.exec(t)?.[0] ?? (short ? `20${short[1]}` : NaN));
  if (!Number.isFinite(year)) return null;
  const named = MONTHS.findIndex((m) => t.startsWith(m));
  const numeric = Number(/^(\d{1,2})\s?[/.]/.exec(t)?.[1] ?? /[-/.](\d{2})$/.exec(t)?.[1] ?? NaN);
  const month = named >= 0 ? named : numeric >= 1 && numeric <= 12 ? numeric - 1 : isEnd ? 11 : 0;
  return Math.min(year * 12 + month + (isEnd ? 1 : 0), now);
}

const CASUAL = /\b(intern|internship|trainee|volunteer|part[\s-]time|student|work placement|apprentice)\b/i;
const isBullet = (line: string) => /^[-•*▪·●◦–]\s*/.test(line);
const clean = (line: string) => line.replace(/^[-•*▪·●◦–\s]+/, "").trim();

export function parseResume(resumeText: string, today = new Date()): ParsedResume {
  const now = today.getFullYear() * 12 + today.getMonth() + 1;
  const lines = resumeText.slice(0, 40000).split(/\r?\n/).map((l) => l.trim()).filter((l) => /[a-z0-9]/i.test(l));
  const text: ParsedResume["text"] = { top: [], experience: [], skills: [], education: [], certifications: [], projects: [] };
  const sections = new Set<Section>();
  const jobs: Job[] = [];
  let section: Section = "top";
  let pending: string[] = []; // unbulleted lines that may be the next job's title and employer

  for (const line of lines) {
    const label = clean(line).replace(/[:\s]+$/, "");
    const inline = /^([A-Za-z &/]{4,40}):\s*(.+)$/.exec(line);
    const headingText = inline ? inline[1] : label;
    const heading = !isBullet(line) && headingText.split(/\s+/).length <= 5 && !/\d|,/.test(headingText) ? SECTION_NAMES.find(([, re]) => re.test(headingText)) : undefined;
    if (heading) {
      section = heading[0];
      sections.add(section);
      pending = [];
      if (inline) text[section].push(inline[2]);
      continue;
    }
    text[section].push(clean(line));
    if (section === "education" || section === "certifications" || section === "skills") continue;

    const range = RANGE.exec(line);
    if (range && line.length < 160 && !isBullet(line)) {
      const start = toMonths(range[1], false, now);
      const end = toMonths(range[2], true, now);
      if (start !== null && end !== null && end >= start && start > 1950 * 12) {
        // The title is beside the dates or in the short lines just above them.
        const header = [...pending.slice(-2), line.replace(RANGE, " ").replace(/[()|]/g, " ")].join(" | ").trim();
        const previous = jobs[jobs.length - 1];
        if (previous) previous.lines = previous.lines.filter((l) => !pending.slice(-2).includes(l));
        jobs.push({ header, start, end, lines: [], casual: CASUAL.test(header) });
        pending = [];
        continue;
      }
    }
    const job = jobs[jobs.length - 1];
    if (job && jobs.length > 0) {
      // A short line straight after the dates is the title or employer, not something they did.
      if (!isBullet(line) && job.lines.length === 0 && line.length < 80 && !/[.;]$/.test(line)) {
        job.header += ` | ${line}`;
        job.casual = CASUAL.test(job.header);
      } else job.lines.push(clean(line));
    }
    if (!isBullet(line) && line.length < 100) pending.push(clean(line));
    else pending = [];
  }
  return { sections, jobs, text, full: lines.join("\n") };
}

// ---------------------------------------------------------------- Matching

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const SENIOR_WORDS = /\b(senior|sr|junior|jr|lead|principal|staff|head|associate|assistant|chief|regional|deputy|i{1,3}|iv)\b/gi;

type SkillSource = Map<string, { skill: Skill; term: string }>;

function creditIn(source: SkillSource, name: string): number {
  if (source.has(name)) return 1;
  const related = RELATED_SKILLS.get(name);
  return related && [...related].some((r) => source.has(r)) ? 0.4 : 0;
}

/** How much of a requirement is proved by this text (0 to 1). */
function requirementCredit(req: Requirement, skills: SkillSource, stems: Set<string>): number {
  const wordShare = req.stems.size ? [...req.stems].filter((s) => stems.has(s)).length / req.stems.size : 0;
  if (req.skills.length === 0) return clamp(wordShare * 1.5, 0, 1);
  const credits = req.skills.map(({ skill }) => creditIn(skills, skill.name)).sort((a, b) => b - a);
  const share = req.anyOne ? credits[0] * 0.7 + (credits[1] ?? credits[0]) * 0.3 : credits.reduce((s, c) => s + c, 0) / credits.length;
  return clamp(share * 0.85 + wordShare * 0.35, 0, 1);
}

function titleMatch(job: JobSpec, header: string): number {
  const headerSkills = skillsIn(header);
  const headerStems = contentStems(header.replace(SENIOR_WORDS, " "));
  const wanted = contentStems(job.title.replace(SENIOR_WORDS, " "));
  const words = wanted.size ? [...wanted].filter((s) => headerStems.has(s)).length / wanted.size : 0;
  const names = [...job.titleSkills];
  const skill = names.length ? Math.max(...names.map((n) => creditIn(headerSkills, n))) : 0;
  return Math.max(words, skill);
}

export type JobMatch = {
  fit: number;
  relevantYears: number;
  matched: string[];
  missing: string[];
  /** Skills claimed in the summary or skills list that no job, project or course backs up. */
  unsupported: number;
  evidence: string;
};

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function matchJob(job: JobSpec, resume: ParsedResume): JobMatch {
  const weight = (r: Requirement) => KIND_WEIGHT[r.kind];
  const main = job.requirements.filter((r) => r.kind !== "nice");
  const jobTexts = resume.jobs.map((j) => [j.header, ...j.lines].join("\n"));

  // 1. Which jobs were relevant, and for how long? Overlapping jobs are not counted twice.
  const months = new Map<number, number>();
  resume.jobs.forEach((j, i) => {
    const skills = skillsIn(jobTexts[i]);
    const stems = contentStems(jobTexts[i]);
    const total = main.reduce((s, r) => s + weight(r), 0) || 1;
    const covered = main.reduce((s, r) => s + weight(r) * requirementCredit(r, skills, stems), 0) / total;
    const title = titleMatch(job, j.header);
    const relevance = clamp(title * 0.6 + covered * 1.1 - 0.12, 0, 1) * (j.casual ? 0.4 : 1);
    for (let m = j.start; m < j.end; m++) months.set(m, Math.max(months.get(m) ?? 0, relevance));
  });
  const relevantYears = [...months.values()].reduce((s, r) => s + r, 0) / 12;
  const yearsShare = clamp(relevantYears / Math.max(job.years * 0.8, 0.5), 0, 1);

  // 2. Credit each requirement by where the proof is.
  const proven = [...jobTexts, ...resume.text.projects, ...(resume.jobs.length ? [] : resume.text.experience)].join("\n");
  const papers = [...resume.text.certifications, ...resume.text.education].join("\n");
  const claimed = [...resume.text.top, ...resume.text.skills].join("\n");
  const [provenSkills, paperSkills, claimedSkills] = [proven, papers, claimed].map(skillsIn);
  const [provenStems, paperStems, claimedStems] = [proven, papers, claimed].map(contentStems);
  const claimValue = 0.1 + 0.55 * yearsShare;
  const credit = (r: Requirement) =>
    Math.max(
      requirementCredit(r, provenSkills, provenStems),
      requirementCredit(r, paperSkills, paperStems) * 0.9,
      requirementCredit(r, new Map([...claimedSkills, ...provenSkills, ...paperSkills]), new Set([...claimedStems, ...provenStems])) * claimValue
    );
  const share = (kinds: Kind[]) => {
    const list = job.requirements.filter((r) => kinds.includes(r.kind));
    const total = list.reduce((s, r) => s + weight(r), 0);
    return total ? list.reduce((s, r) => s + weight(r) * credit(r), 0) / total : null;
  };
  const core = share(["must", "duty", "intro"]) ?? 0;
  const extra = share(["nice"]);

  // 3. Combine. Job descriptions ask for more than anyone writes down, so about 70% is an excellent match.
  const title = resume.jobs.reduce((best, j) => Math.max(best, titleMatch(job, j.header) * (j.casual ? 0.5 : 1)), 0);
  const coverage = clamp((core - 0.15) / 0.62, 0, 1) ** 1.25;
  const base = coverage * 0.75 + title * yearsShare * 0.2 + (extra ?? coverage) * 0.05;
  // A must-have with no proof counts against the match, and so does a work history with no specifics at all.
  const musts = job.requirements.filter((r) => r.kind === "must");
  const unmet = musts.length ? musts.filter((r) => credit(r) < 0.35).length / musts.length : 0;
  const workLines = resume.jobs.filter((j) => !j.casual).flatMap((j) => j.lines);
  const specific = workLines.some((l) => RESULT.test(l) || COUNT.test(l)) ? 1 : 0.7;
  const fit = Math.round(100 * clamp(base, 0, 1) * (0.25 + 0.75 * yearsShare) * (1 - 0.5 * unmet) * specific);

  // 4. Name what was found and what wasn't, in the job description's own words.
  const matched = new Map<string, string>();
  const missing = new Map<string, string>();
  for (const r of [...job.requirements].sort((a, b) => weight(b) - weight(a))) {
    const found = r.skills.filter(({ skill }) => provenSkills.has(skill.name) || paperSkills.has(skill.name) || (claimedSkills.has(skill.name) && claimValue > 0.5));
    found.forEach(({ skill, term }) => matched.set(skill.name, capitalise(term)));
    if (r.kind === "nice" || r.kind === "intro" || (r.anyOne && found.length > 0)) continue;
    r.skills.filter((s) => !found.includes(s)).forEach(({ skill, term }) => missing.set(skill.name, capitalise(term)));
  }
  const unique = (m: Map<string, string>) => [...new Map([...m.values()].map((v) => [v.toLowerCase(), v])).values()];
  const missingList = unique(missing);
  if (yearsShare < 0.9) missingList.unshift(`${job.years}+ years of relevant experience`);

  const scoreLine = (line: string) => {
    const [skills, stems] = [skillsIn(line), contentStems(line)];
    return main.reduce((s, r) => s + weight(r) * requirementCredit(r, skills, stems), 0);
  };
  const evidence = workLines.slice(0, 40).map((line) => ({ line, score: scoreLine(line) })).sort((a, b) => b.score - a.score)[0];

  return {
    fit,
    relevantYears: Math.round(relevantYears * 10) / 10,
    matched: unique(matched).slice(0, 8),
    missing: missingList.slice(0, 6),
    unsupported: [...claimedSkills.keys()].filter((n) => !provenSkills.has(n) && !paperSkills.has(n)).length / Math.max(claimedSkills.size, 1),
    evidence: evidence && evidence.score > 0 ? evidence.line : ""
  };
}

// ---------------------------------------------------------------- The six scores

export type RuleDimension = { dimension: string; score: number; evidenceSnippet: string; scoreReason: string };
export type RuleScore = { fit: number; total: number; dimensions: RuleDimension[]; matched: string[]; missing: string[] };

const RESULT = /(?:\d[\d,.]*\s?%|[$€£₹]\s?\d|\bfrom\s+[$€£₹]?\d[\d,.]*\S*(?:\s\w+)?\s+to\s+[$€£₹]?\d|\bby\s+(?:over\s+|about\s+|nearly\s+)?\d|\b\d+(?:\.\d+)?x\b)/i;
const COUNT = /\b(?!(?:19|20)\d{2}\b)\d[\d,.]*\+?\s?(?:k|m|bn|million|billion|[a-z]{3,})/i;
const OWNED = /^(?:\w+ly\s+)?(led|lead|own|owned|architected|founded|directed|headed|managed|manage|drove|built|build|designed|design|launched|introduced|established|created|negotiated|spearheaded|oversaw|ran|run|rebuilt|redesigned|implemented|initiated|restructured|set up|won|opened|supervised|supervise|chaired)\b/i;
const PEOPLE = /\b(mentor\w*|coach\w*|supervis\w+|direct reports|(?:team|crew|staff|squad) of|managed? (?:a |the )?(?:team|\d+)|led (?:a |the )?(?:team|\d+)|precept\w*|trained|hired|recruited)\b/i;
const VAGUE = /\b(responsible for|helped|assisted|worked (?:closely )?(?:on|with)|participated|involved in|various|duties included|supported the|familiar with|exposure to|as needed|day-to-day|etc|team player|hard[\s-]?working|passionate|motivated|dedicated|rockstar|ninja|guru|world[\s-]class|best in class)\b/gi;
const BIG_TITLE = /\b(director|head of|vp|vice president|chief|principal|general manager|partner|executive chef|head chef|superintendent)\b/i;
const LEAD_TITLE = /\b(senior|sr|lead|staff|manager|supervisor|specialist|charge)\b/i;

/** A word-for-word excerpt, cut at a word, so the results page can show it as a quote. */
function excerpt(line: string): string {
  if (line.length <= 150) return line;
  return line.slice(0, 150).replace(/\s+\S*$/, "");
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function scoreResume(resumeText: string, job: JobSpec | null, today = new Date()): RuleScore {
  const resume = parseResume(resumeText, today);
  const match = job ? matchJob(job, resume) : null;
  const real = resume.jobs.filter((j) => !j.casual);
  const lines = resume.jobs.length ? resume.jobs.flatMap((j) => j.lines) : [...resume.text.experience, ...resume.text.projects];
  const workLines = real.length ? real.flatMap((j) => j.lines) : lines;

  const worked = new Set<number>();
  real.forEach((j) => { for (let m = j.start; m < j.end; m++) worked.add(m); });
  const years = worked.size / 12;
  const results = workLines.filter((l) => RESULT.test(l));
  const counts = workLines.filter((l) => !RESULT.test(l) && COUNT.test(l));
  const owned = workLines.filter((l) => OWNED.test(l));
  const people = workLines.filter((l) => PEOPLE.test(l));
  const vague = resume.full.match(VAGUE)?.length ?? 0;
  const headers = real.map((j) => j.header).join("\n");
  const unsupported = match?.unsupported ?? 0;
  const thin = years < 2;

  const rows: RuleDimension[] = [];
  const add = (dimension: string, score: number, line: string | undefined, scoreReason: string) =>
    rows.push({ dimension, score: clamp(Math.round(score), 1, 5), evidenceSnippet: line ? excerpt(line) : "No clear evidence found", scoreReason });

  // Role Fit
  if (match && job) {
    const fit = match.fit;
    add(
      "Role Fit",
      fit >= 85 ? 5 : fit >= 65 ? 4 : fit >= 45 ? 3 : fit >= 22 ? 2 : 1,
      match.evidence,
      `About ${plural(Math.round(match.relevantYears), "year")} in related work; the job asks for ${job.years}. ${match.missing.length ? `Not found: ${match.missing.slice(0, 2).join(", ")}.` : "The main requirements were found."}`
    );
  } else {
    const depth = clamp(1 + Math.min(years, 6) / 3 + Math.min(results.length, 4) / 3, 1, 5);
    add("Role Fit", depth, results[0] ?? workLines[0], "No job description was given, so this reflects the depth of the work history.");
  }

  // Scope & Seniority
  const big = BIG_TITLE.test(headers);
  const scope = 1 + (years >= 2 ? 1 : 0) + (years >= 5 ? 0.5 : 0) + (big ? 1.5 : LEAD_TITLE.test(headers) ? 0.7 : 0) + (people.length ? 0.6 : 0) + (counts.length + results.length >= 4 ? 0.6 : 0);
  add("Scope & Seniority", thin ? Math.min(scope, 1.4) : scope, people[0] ?? counts[0] ?? owned[0], `${plural(Math.round(years), "year")} of work history${big ? ", including a senior leadership title" : people.length ? ", with responsibility for other people" : ""}.`);

  // Evidence & Metrics
  const proof = results.length + counts.length * 0.4;
  const evidence = proof >= 3.6 ? 5 : proof >= 2.4 ? 4 : proof >= 1.4 ? 3 : proof >= 0.8 ? 2 : 1;
  add("Evidence & Metrics", thin ? Math.min(evidence, 2) : evidence, results[0] ?? counts[0], results.length ? `${plural(results.length, "result")} with a number attached.` : counts.length ? "Some amounts are given, but no measured results." : "No measured results were found.");

  // Ownership & Leadership
  const ownership = 1 + Math.min(owned.length, 6) * 0.45 + Math.min(people.length, 2) * 0.6;
  add("Ownership & Leadership", thin ? Math.min(ownership, 1.4) : ownership, people[0] ?? owned[0], owned.length + people.length ? `${plural(new Set([...owned, ...people]).size, "line")} describing work they led, built or managed.` : "Nothing says what they led or decided.");

  // Clarity & Structure
  const has = (s: Section) => resume.sections.has(s);
  const clarity = 1.9 + (has("experience") || resume.jobs.length ? 0.8 : 0) + (has("skills") ? 0.4 : 0) + (has("education") ? 0.4 : 0) + (resume.jobs.length ? 0.6 : 0) + (lines.length >= 5 ? 0.6 : 0) - Math.min(vague, 6) * 0.25 - (resume.full.length < 500 ? 1 : 0);
  add("Clarity & Structure", clarity, undefined, resume.jobs.length ? "Jobs, dates and sections could be read clearly." : "No dated work history could be read.");
  rows[rows.length - 1].evidenceSnippet = `${plural(resume.jobs.length, "dated job")}, ${plural(resume.sections.size, "labelled section")}`;

  // Risk Signals: a higher score means fewer concerns.
  const concerns: string[] = [];
  let risk = 5;
  const ordered = [...resume.jobs].sort((a, b) => a.start - b.start);
  let latest = ordered[0]?.end ?? 0;
  let gap = 0;
  for (const j of ordered) {
    gap = Math.max(gap, j.start - latest);
    latest = Math.max(latest, j.end);
  }
  if (gap >= 9) { risk -= 1; concerns.push(`a gap of about ${gap} months`); }
  const short = real.filter((j) => j.end - j.start < 12).length;
  if (short >= 2) { risk -= 1; concerns.push(`${short} jobs under a year`); }
  if (!resume.jobs.length) { risk -= 2; concerns.push("no dated jobs"); }
  if (vague >= 3) { risk -= vague >= 6 ? 2 : 1; concerns.push("vague wording"); }
  if (!results.length && proof < 1.6) { risk -= 1; concerns.push("no measured results"); }
  if (thin) { risk -= 1; concerns.push("under two years of work history"); }
  if (unsupported > 0.6 && (match?.relevantYears ?? 0) < 1.5) { risk -= 2; concerns.push("skills listed that no job backs up"); }
  add("Risk Signals", risk, undefined, concerns.length ? `Check: ${concerns.join(", ")}.` : "No gaps, very short jobs or vague claims stood out.");
  rows[rows.length - 1].evidenceSnippet = concerns.length ? capitalise(concerns[0]) : "None found";

  return {
    fit: match?.fit ?? 0,
    total: rows.reduce((s, r) => s + r.score, 0),
    dimensions: rows,
    matched: match?.matched ?? [],
    missing: match?.missing ?? []
  };
}
