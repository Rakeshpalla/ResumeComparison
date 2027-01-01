import { GoogleGenerativeAI } from "@google/generative-ai";

// Tried in order until one works. Google retires models, so the last one is an alias that always
// points at the current Flash-Lite. Flash-Lite answers fast enough to fit the request time limit.
const MODEL_CANDIDATES = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest"
] as const;
export type GeminiModel = (typeof MODEL_CANDIDATES)[number];

let _client: GoogleGenerativeAI | null = null;

export function getGeminiClient(): GoogleGenerativeAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  if (!_client) _client = new GoogleGenerativeAI(key);
  return _client;
}

/**
 * True if ANY AI provider is configured. Claude is preferred; Gemini is fallback.
 * Callers should still gracefully fall back to rule-based scoring if AI returns null.
 */
export function isAiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) || Boolean(process.env.GEMINI_API_KEY);
}

function isRateLimit(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("429") || msg.includes("Too Many Requests") || msg.includes("quota");
}

function retryDelaySecs(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  const m = msg.match(/retry in ([\d.]+)s/i);
  return m ? Math.min(Math.ceil(Number(m[1])), 60) : 15;
}

/** Calls Gemini and returns parsed JSON, or null on any failure. Tries model candidates in order. */
export async function callGeminiJson<T>(prompt: string, timeoutMs?: number): Promise<T | null> {
  const result = await callGeminiJsonWithModel<T>(prompt, timeoutMs);
  return result?.data ?? null;
}

/**
 * Like callGeminiJson but also returns the model name that succeeded.
 * Used by callers that need to tag scoringEngine on the result.
 * `timeoutMs` limits each model and `deadlineMs` limits all of them together.
 */
export async function callGeminiJsonWithModel<T>(
  prompt: string,
  timeoutMs = 8_000,
  deadlineMs = Infinity
): Promise<{ data: T; modelName: GeminiModel } | null> {
  const client = getGeminiClient();
  if (!client) return null;

  const started = Date.now();
  for (const modelName of MODEL_CANDIDATES) {
    const limit = Math.min(timeoutMs, deadlineMs - (Date.now() - started));
    if (limit <= 0) break;
    try {
      const model = client.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
          maxOutputTokens: 8192
        }
      });

      // Race the Gemini call against a timeout
      const callPromise = model.generateContent(prompt);
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Gemini timeout")), limit)
      );

      const result = await Promise.race([callPromise, timeoutPromise]);
      const text = result.response.text();
      return { data: JSON.parse(text) as T, modelName };

    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isRateLimit(err)) {
        // Don't wait — move to the next model immediately so the page doesn't stall
        console.warn(`[AI] ${modelName} rate limited — skipping to next model`);
        continue;
      }
      // 404 = model not found, try next
      if (msg.includes("404") || msg.includes("not found")) {
        console.error(`[AI] ${modelName} is no longer available. Update MODEL_CANDIDATES in geminiClient.ts`);
        continue;
      }
      console.error(`[AI] ${modelName} failed:`, msg.slice(0, 200));
      continue;
    }
  }

  console.error("[AI] All Gemini model candidates failed — falling back to rule-based");
  return null;
}
