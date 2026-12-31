import type { RankedCandidate } from "../components/results/types";
import { JOB_POINTS, STATUS_LABEL, SCORE_RULE, STRENGTH_POINTS, jobParts, requirementSummary, resultLabel, type RequirementStatus } from "./overallScore";

/** Everything here runs in the visitor's browser, so exporting sends no candidate data anywhere. */
export type ExportData = { job: string; date: string; ranked: RankedCandidate[]; aiPowered: boolean; unscored: string[]; nameOf: (filename: string) => string };
type Cell = string | number;

const NOTE = "Scores can be wrong. Read the resume before you decide.";
/** Full write-ups in the PDF. Everyone is in its ranking table. */
const PDF_DETAILS = 20;

const checklistOf = (d: ExportData) => d.ranked.find((c) => c.requirements?.length)?.requirements ?? [];

function rankingRows(d: ExportData): Cell[][] {
  const hasJob = d.ranked.some((c) => c.overall !== undefined);
  const checklist = checklistOf(d);
  const dimensions = d.ranked[0]?.dimensions.map((x) => x.dimension) ?? [];
  const header: Cell[] = [
    "Rank",
    "Candidate",
    ...(hasJob ? ["Score (out of 100)"] : []),
    "Result",
    ...(hasJob ? [`Job requirements (out of ${JOB_POINTS})`] : []),
    `Resume strength (out of ${STRENGTH_POINTS})`,
    ...checklist.map((r) => `${r.text} (${r.must ? "must have" : "nice to have"})`),
    ...dimensions.map((name) => `${name} (out of 5)`),
    "File"
  ];
  const rows = d.ranked.map((c): Cell[] => [
    c.rank,
    d.nameOf(c.filename),
    ...(hasJob ? [c.overall ?? 0] : []),
    resultLabel(c).label,
    ...(hasJob ? [c.jobPoints ?? 0] : []),
    c.total,
    ...checklist.map((_, i) => (c.requirements?.[i] ? STATUS_LABEL[c.requirements[i].status] : "")),
    ...dimensions.map((_, i) => c.dimensions[i]?.score ?? ""),
    c.filename
  ]);
  return [header, ...rows];
}

function evidenceRows(d: ExportData): Cell[][] {
  return [
    ["Rank", "Candidate", "Checked", "Result", "Evidence", "Exact words from the resume?", "Reason"],
    ...d.ranked.flatMap((c) => [
      ...(c.requirements ?? []).map((r): Cell[] => [c.rank, d.nameOf(c.filename), r.text, STATUS_LABEL[r.status], r.evidence, r.evidence ? (r.evidenceInResume ? "Yes" : "No") : "", r.note]),
      ...c.dimensions.map((x): Cell[] => [c.rank, d.nameOf(c.filename), x.dimension, `${x.score} of 5`, x.evidenceSnippet, x.evidenceSnippet ? (x.evidenceInResume ? "Yes" : "No") : "", x.scoreReason ?? ""])
    ])
  ];
}

export function toCsv(d: ExportData): string {
  const cell = (value: Cell) => {
    // A resume can contain text a spreadsheet would run as a formula. A leading quote mark makes it plain text.
    const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  // The first character tells Excel the file is UTF-8, so names with accents open correctly.
  return "\ufeff" + rankingRows(d).map((row) => row.map(cell).join(",")).join("\r\n");
}

const xml = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

/** Style numbers match the cellXfs list in styles.xml below. */
const STATUS_STYLE: Record<string, number> = { "Met": 2, "Partly met": 3, "Not found": 4, "Strong match": 2, "Good match": 2, "Partial match": 3, "Weak match": 4 };

function sheetXml(rows: Cell[][], widths: (header: string) => number): string {
  const body = rows
    .map((row, r) => {
      const cells = row.map((value, c) => {
        const at = `${columnName(c)}${r + 1}`;
        const style = r === 0 ? 1 : STATUS_STYLE[String(value)] ?? 5;
        return typeof value === "number"
          ? `<c r="${at}" s="${style}"><v>${value}</v></c>`
          : `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value.slice(0, 32000))}</t></is></c>`;
      });
      return `<row r="${r + 1}">${cells.join("")}</row>`;
    })
    .join("");
  const last = `${columnName(rows[0].length - 1)}${rows.length}`;
  const cols = rows[0].map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${widths(String(h))}" customWidth="1"/>`).join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols><sheetData>${body}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`
  );
}

const width = (header: string) =>
  header === "Rank" ? 7 : /^(Evidence|Reason)$/.test(header) ? 60 : /^(Candidate|File|Checked)$/.test(header) ? 30 : 18;

export async function toXlsx(d: ExportData): Promise<Uint8Array> {
  const { default: JSZip } = await import("jszip");
  const about: Cell[][] = [
    ["About", "Details"],
    ["Job", d.job.slice(0, 5000) || "No job description"],
    ["Date", d.date],
    ["Resumes ranked", d.ranked.length],
    ["Scored by", d.aiPowered ? "AI" : "Fixed rules (AI was unavailable)"],
    ["How the score works", checklistOf(d).length ? `Up to ${JOB_POINTS} points for the job requirements, plus up to ${STRENGTH_POINTS} for resume strength. ${SCORE_RULE}` : `Resume strength is six scores of up to 5 points each.`],
    ["Not scored", d.unscored.join(", ") || "None"],
    ["Please note", NOTE]
  ];
  const sheets: [string, string][] = [
    ["Ranking", sheetXml(rankingRows(d), width)],
    ["Evidence", sheetXml(evidenceRows(d), width)],
    ["About", sheetXml(about, (h) => (h === "Details" ? 100 : 24))]
  ];
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}</Types>`);
  zip.file("_rels/.rels", `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map(([name], i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `${head}<Relationships xmlns="${pkg}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId9" Type="${rel}/styles" Target="styles.xml"/></Relationships>`);
  const fill = (rgb: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/></patternFill></fill>`;
  const font = (rgb: string, bold: boolean) => `<font>${bold ? "<b/>" : ""}<sz val="11"/><color rgb="FF${rgb}"/><name val="Calibri"/></font>`;
  const xf = (f: number, bg: number) => `<xf numFmtId="0" fontId="${f}" fillId="${bg}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`;
  zip.file("xl/styles.xml", `${head}<styleSheet xmlns="${main}"><fonts count="5">${font("1D2B27", false)}${font("FFFFFF", true)}${font("0B6B4F", true)}${font("7A4B00", true)}${font("A32A17", true)}</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("0E3B32")}${fill("DCEFE6")}${fill("FFEBC2")}${fill("FBDCD4")}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(1, 2)}${xf(2, 3)}${xf(3, 4)}${xf(4, 5)}${xf(0, 0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  sheets.forEach(([, content], i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, content));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export async function toPdf(d: ExportData): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const hex = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4), 16) / 255);
  const [ink, muted, pine, brand, rule, mint] = ["1D2B27", "55645F", "0E3B32", "00735A", "DDD6C8", "DCEFE6"].map(hex);
  const tone = { ok: hex("0B6B4F"), warn: hex("7A4B00"), bad: hex("A32A17") };
  const statusTone: Record<RequirementStatus, keyof typeof tone> = { met: "ok", partly: "warn", missing: "bad" };

  // The built-in PDF fonts cover Western European letters only. Others lose their accents, or become "?".
  const known = new Set(regular.getCharacterSet());
  const clean = (text: string) =>
    [...text.replace(/\s+/g, " ")]
      .map((c) => (known.has(c.codePointAt(0)!) ? c : [...c.normalize("NFKD")].filter((p) => known.has(p.codePointAt(0)!)).join("") || (/\p{M}/u.test(c) ? "" : "?")))
      .join("");
  type Font = typeof regular;
  const wrap = (text: string, font: Font, size: number, max: number): string[] => {
    const lines: string[] = [];
    let line = "";
    for (let word of clean(text).split(" ")) {
      while (font.widthOfTextAtSize(word, size) > max) {
        let n = word.length - 1;
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > max) n--;
        if (line) { lines.push(line); line = ""; }
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > max) { lines.push(line); line = word; } else line = next;
    }
    return line ? [...lines, line] : lines;
  };

  const [W, H, M] = [595, 842, 48];
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const room = (needed: number) => {
    if (y - needed < M + 14) { page = pdf.addPage([W, H]); y = H - M; }
  };
  const write = (text: string, o: { size?: number; font?: Font; color?: typeof ink; x?: number; max?: number; gap?: number } = {}) => {
    const { size = 10, font = regular, color = ink, x = M, max = W - M - x, gap = 0 } = o;
    for (const line of wrap(text, font, size, max)) {
      room(size * 1.4);
      y -= size * 1.4;
      page.drawText(line, { x, y: y + size * 0.3, size, font, color });
    }
    y -= gap;
  };
  const right = (text: string, atY: number, o: { size?: number; font?: Font; color?: typeof ink } = {}) => {
    const { size = 10, font = bold, color = ink } = o;
    page.drawText(clean(text), { x: W - M - font.widthOfTextAtSize(clean(text), size), y: atY, size, font, color });
  };
  const line = () => page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: rule });
  const scoreOf = (c: RankedCandidate) => (c.overall !== undefined ? `${c.overall} / 100` : `${c.total} / ${STRENGTH_POINTS}`);
  const hasChecklist = checklistOf(d).length > 0;

  write("Candidate ranking", { size: 22, font: bold, color: pine, gap: 4 });
  write(d.job ? d.job.split("\n").find((l) => l.trim())!.slice(0, 200) : "No job description", { size: 12, font: bold });
  write(`${d.ranked.length} resumes ranked on ${d.date}. ${NOTE}`, { color: muted, gap: 6 });
  if (hasChecklist) {
    write(`How the score works: up to ${JOB_POINTS} points for the job requirements, plus up to ${STRENGTH_POINTS} for resume strength. Everyone is checked against the same list. ${SCORE_RULE}`, { color: muted, gap: 8 });
  }
  if (!d.aiPowered) write("AI scoring was unavailable, so these are simpler rule-based scores.", { color: tone.warn, gap: 8 });
  if (d.unscored.length) write(`${d.unscored.length} more resumes have no score and are not in this ranking.`, { color: tone.warn, gap: 8 });

  for (const c of d.ranked) {
    room(34);
    line();
    y -= 4;
    const top = y - 12;
    page.drawText(String(c.rank), { x: M, y: top, size: 10, font: bold, color: ink });
    right(scoreOf(c), top, { size: 11 });
    const label = resultLabel(c);
    write(d.nameOf(c.filename), { x: M + 30, max: 330, font: bold });
    write(`${label.label}${c.requirements?.length ? `. ${requirementSummary(c.requirements)}` : ""}`, { x: M + 30, max: 330, size: 9, color: tone[label.tone], gap: 4 });
  }

  for (const c of d.ranked.slice(0, PDF_DETAILS)) {
    page = pdf.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 86, width: W, height: 86, color: mint });
    y = H - 24;
    right(scoreOf(c), H - 48, { size: 18, color: pine });
    write(`${c.rank}. ${d.nameOf(c.filename)}`, { size: 16, font: bold, color: pine, max: 370 });
    write(c.jobPoints !== undefined ? `${c.requirements?.length ? jobParts(c.requirements).map((p) => `${p.name} ${p.points} of ${p.of}`).join(", ") : `Job requirements ${c.jobPoints} of ${JOB_POINTS}`}, resume strength ${c.total} of ${STRENGTH_POINTS}` : `Resume strength ${c.total} of ${STRENGTH_POINTS}`, { max: 370 });
    y = Math.min(y, H - 86) - 10;
    const item = (title: string, result: string, color: typeof ink, evidence: string, exact: boolean | undefined, why: string) => {
      room(44);
      y -= 5;
      right(result, y - 11, { size: 9, color });
      write(title, { font: bold, max: 390 });
      if (evidence) write(exact ? `"${evidence}"` : `${d.aiPowered ? "AI summary" : "Not a direct quote"}: ${evidence}`, { size: 9, color: exact ? brand : muted, max: 390 });
      if (why) write(why, { size: 9, color: muted, max: 390 });
      y -= 4;
      line();
    };
    if (c.requirements?.length) {
      write("Job requirements", { size: 13, font: bold, color: pine, gap: 2 });
      c.requirements.forEach((r) => item(`${r.text}${r.must ? "" : " (nice to have)"}`, STATUS_LABEL[r.status], tone[statusTone[r.status]], r.evidence, r.evidenceInResume, r.note));
      y -= 12;
    }
    room(70);
    write("Resume strength", { size: 13, font: bold, color: pine, gap: 2 });
    c.dimensions.forEach((x) => item(x.dimension, `${x.score} of 5`, ink, x.evidenceSnippet, x.evidenceInResume, x.scoreReason ?? ""));
  }
  if (d.ranked.length > PDF_DETAILS) {
    y -= 14;
    write(`Details are shown for the top ${PDF_DETAILS}. The Excel export has them for everyone.`, { color: muted });
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => p.drawText(`HireSignal   Page ${i + 1} of ${pages.length}`, { x: M, y: 26, size: 8, font: regular, color: muted }));
  pdf.setTitle("Candidate ranking");
  return pdf.save();
}
