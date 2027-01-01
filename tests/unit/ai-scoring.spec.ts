import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { jobKeyFor, scoreKeyFor, parsePerResumeScore, rankScored, scoreOneResume, type SavedScore } from "../../src/lib/ai/aiRanking";
import { callClaudeJson } from "../../src/lib/ai/claudeClient";

// The AI client is created once per process, so these tests share one stand-in AI server.
test.describe.configure({ mode: "serial" });

const NAMES = [
  "Role Fit",
  "Scope & Seniority",
  "Evidence & Metrics",
  "Ownership & Leadership",
  "Clarity & Structure",
  "Risk Signals"
];
const CHECKLIST = [{ text: "Nursing", must: true }, { text: "Spanish", must: false }];
const answer = (score = 4) => ({
  total: 999,
  requirements: [
    { id: 1, status: "met", evidence: "Ran a ward", note: "n" },
    { id: 2, status: "missing", evidence: "made up", note: "n" }
  ],
  dimensions: NAMES.map((dimension) => ({ dimension, score, evidenceSnippet: "e", scoreReason: "r" })),
  risks: [],
  interviewKit: { verifyQuestions: [], proofRequests: [] }
});

type Reply = { status?: number; text?: string; stop?: string; delayMs?: number };
let server: Server;
let calls = 0;
let reply: (body: string, call: number) => Reply;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const { status = 200, text = "", stop = "end_turn", delayMs = 0 } = reply(body, ++calls);
      setTimeout(() => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(
          JSON.stringify(
            status === 200
              ? { id: "m", type: "message", role: "assistant", model: "x", stop_reason: stop, content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } }
              : { type: "error", error: { type: "error", message: "nope" } }
          )
        );
      }, delayMs);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.ANTHROPIC_API_KEY = "test";
  delete process.env.GEMINI_API_KEY;
});
test.afterAll(() => void server.close());
test.beforeEach(() => void (calls = 0));

const call = (extra = {}) => callClaudeJson<{ ok: boolean }>({ system: "s", user: "u", timeoutMs: 5_000, deadlineMs: 15_000, ...extra });

test("retries a temporary error twice, then succeeds", async () => {
  reply = (_b, n) => (n < 3 ? { status: 529 } : { text: '{"ok":true}' });
  expect(await call()).toEqual({ ok: true });
  expect(calls).toBe(3);
});

test("stops after two retries", async () => {
  reply = () => ({ status: 500 });
  expect(await call()).toBeNull();
  expect(calls).toBe(3);
});

test("does not retry a permanent error such as a bad key", async () => {
  reply = () => ({ status: 401 });
  expect(await call()).toBeNull();
  expect(calls).toBe(1);
});

test("retries invalid JSON and cut-off answers", async () => {
  reply = (_b, n) => (n === 1 ? { text: "not json" } : n === 2 ? { text: '{"ok":true}', stop: "max_tokens" } : { text: '{"ok":true}' });
  expect(await call()).toEqual({ ok: true });
  expect(calls).toBe(3);
});

test("a slow AI is cut off at the time limit", async () => {
  reply = () => ({ text: '{"ok":true}', delayMs: 3_000 });
  const start = Date.now();
  expect(await call({ timeoutMs: 300, deadlineMs: 1_000 })).toBeNull();
  expect(Date.now() - start).toBeLessThan(2_000);
});

test("missing scores are rejected, not filled in", () => {
  const missing = answer();
  missing.dimensions.pop();
  expect(parsePerResumeScore(missing, CHECKLIST)).toBeNull();
  expect(parsePerResumeScore({ ...answer(), requirements: answer().requirements.slice(1) }, CHECKLIST)).toBeNull();
  expect(parsePerResumeScore(answer(9), CHECKLIST)).toBeNull();
});

test("total is the real sum, and results follow the checklist, not the AI's own list", () => {
  const score = parsePerResumeScore(answer(4), CHECKLIST);
  expect(score?.total).toBe(24);
  expect(score?.requirements.map((r) => [r.text, r.must, r.status, r.evidence])).toEqual([
    ["Nursing", true, "met", "Ran a ward"],
    ["Spanish", false, "missing", ""]
  ]);
  expect(parsePerResumeScore(answer(), [])?.requirements).toEqual([]);
  const noProof = { ...answer(), requirements: [{ id: 1, status: "met", evidence: "" }, { id: 2, status: "missing" }] };
  expect(parsePerResumeScore(noProof, CHECKLIST)?.requirements[0].status).toBe("partly");
});

const doc = (id: string) => ({ id, filename: `${id}.pdf`, attributes: [], normalizedText: `${id} fictional resume text `.repeat(5) });

async function scoreAndRank(ids: string[]) {
  const docs = ids.map(doc);
  const scores = new Map<string, SavedScore>();
  for (const d of docs) {
    const score = await scoreOneResume(d, "", []);
    if (score) scores.set(d.id, score);
  }
  return rankScored({ docs, scores, checklist: [] });
}

test("a resume the AI cannot score is named, never given a placeholder score", async () => {
  reply = (body) => (body.includes("bad fictional") ? { status: 400 } : { text: JSON.stringify(answer()) });
  const result = await scoreAndRank(["one", "bad", "two"]);
  expect(result?.ranked.map((r) => r.id).sort()).toEqual(["one", "two"]);
  expect(result?.unscored).toEqual([{ id: "bad", filename: "bad.pdf" }]);
});

test("reports AI failure when nothing could be scored", async () => {
  reply = () => ({ status: 401 });
  expect(await scoreAndRank(["one", "two"])).toBeNull();
});

test("saved scores are kept apart for each job description", () => {
  expect(jobKeyFor("Nurse")).toBe(jobKeyFor("Nurse"));
  expect(jobKeyFor("Nurse")).not.toBe(jobKeyFor("Teacher"));
  expect(jobKeyFor("")).not.toBe(jobKeyFor("Nurse"));
});

test("editing the checklist needs new scores, but changing what is a must-have doesn't", () => {
  const key = scoreKeyFor("job", CHECKLIST);
  expect(scoreKeyFor("job", CHECKLIST.map((r) => ({ ...r, must: !r.must })))).toBe(key);
  expect(scoreKeyFor("job", CHECKLIST.slice(1))).not.toBe(key);
  expect(scoreKeyFor("job", [{ text: "Nursing in a hospital", must: true }, CHECKLIST[1]])).not.toBe(key);

  const score = parsePerResumeScore(answer(4), CHECKLIST)!;
  const scores = new Map<string, SavedScore>(["one", "two"].map((id) => [id, { score, engine: "claude" }]));
  const percent = (checklist: typeof CHECKLIST) => rankScored({ docs: ["one", "two"].map(doc), scores, checklist })!.ranked[0].contextFitPercent;
  expect(percent(CHECKLIST)).toBe(71); // the must-have is met (50 of 70), the nice-to-have isn't
  expect(percent(CHECKLIST.map((r) => ({ ...r, must: !r.must })))).toBe(29);
});

test("an AI remark that a requirement isn't needed is not shown, because the recruiter decides that", () => {
  const noteFor = (note: string) => {
    const raw = answer(4);
    return parsePerResumeScore({ ...raw, requirements: CHECKLIST.map((_, i) => ({ id: i + 1, status: "missing", evidence: "", note })) }, CHECKLIST)!.requirements[0].note;
  };
  expect(noteFor("No language skills listed; not required by job")).toBe("");
  expect(noteFor("No forklift licence mentioned or relevant to role.")).toBe("");
  expect(noteFor("Sales background, no hospital work")).toBe("Sales background, no hospital work");
});

test("when Claude fails, the backup scores the resume, even if its first model was retired", async () => {
  reply = () => ({ status: 401 });
  const realFetch = globalThis.fetch;
  const tried: string[] = [];
  process.env.GEMINI_API_KEY = "test";
  globalThis.fetch = async (input, init) => {
    const model = String(input).match(/googleapis\.com\/.*\/models\/([^:]+):/)?.[1];
    if (!model) return realFetch(input, init);
    tried.push(model);
    return tried.length === 1
      ? Response.json({ error: { message: "This model is no longer available." } }, { status: 404 })
      : Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer()) }] }, finishReason: "STOP" }] });
  };
  try {
    const result = await scoreOneResume(doc("one"), "", []);
    expect(result?.score.total).toBe(24);
    expect(tried).toHaveLength(2);
    expect(result?.engine).toBe(tried[1]);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
  }
});
