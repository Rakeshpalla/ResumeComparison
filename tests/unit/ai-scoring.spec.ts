import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { aiRankDocuments, parsePerResumeScore } from "../../src/lib/ai/aiRanking";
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
const answer = (score = 4) => ({
  total: 999,
  contextFitPercent: 70,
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
  expect(parsePerResumeScore(missing, true)).toBeNull();
  expect(parsePerResumeScore({ ...answer(), contextFitPercent: undefined }, true)).toBeNull();
  expect(parsePerResumeScore(answer(9), true)).toBeNull();
});

test("total is the real sum, a 0% fit stays 0%, and no JD means no fit score", () => {
  expect(parsePerResumeScore(answer(4), true)?.total).toBe(24);
  expect(parsePerResumeScore({ ...answer(), contextFitPercent: 0 }, true)?.contextFitPercent).toBe(0);
  expect(parsePerResumeScore(answer(), false)?.contextFitPercent).toBe(0);
});

const doc = (id: string) => ({ id, filename: `${id}.pdf`, attributes: [], normalizedText: `${id} fictional resume text `.repeat(5) });

test("a resume the AI cannot score is named, never given a placeholder score", async () => {
  reply = (body) => (body.includes("bad fictional") ? { status: 400 } : { text: JSON.stringify(answer()) });
  const result = await aiRankDocuments({ docs: ["one", "bad", "two"].map(doc), contextText: "" });
  expect(result?.ranked.map((r) => r.id).sort()).toEqual(["one", "two"]);
  expect(result?.unscored).toEqual([{ id: "bad", filename: "bad.pdf" }]);
});

test("reports AI failure when nothing could be scored", async () => {
  reply = () => ({ status: 401 });
  expect(await aiRankDocuments({ docs: ["one", "two"].map(doc), contextText: "" })).toBeNull();
});
