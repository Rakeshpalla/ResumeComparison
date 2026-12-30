import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-haiku-4-5";
const MAX_RETRIES = 2;

let _client: Anthropic | null = null;

function getClient(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  // Retries are handled below so that they also cover invalid JSON and share one deadline.
  if (!_client) _client = new Anthropic({ apiKey: key, maxRetries: 0 });
  return _client;
}

export function isClaudeEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

class InvalidAiOutput extends Error {
  name = "InvalidAiOutput";
}

/** Temporary faults worth retrying: timeouts, dropped connections, rate limits, overload, bad JSON. */
function isTemporary(err: unknown): boolean {
  if (err instanceof InvalidAiOutput || err instanceof Anthropic.APIConnectionError) return true;
  if (err instanceof Anthropic.APIError) {
    const status = err.status ?? 0;
    return status === 408 || status === 409 || status === 429 || status >= 500;
  }
  return false;
}

// Explicit labels, because class names are minified in production builds.
function errorLabel(err: unknown): string {
  if (err instanceof InvalidAiOutput) return "INVALID_OUTPUT";
  if (err instanceof Anthropic.APIConnectionTimeoutError) return "TIMEOUT";
  if (err instanceof Anthropic.APIConnectionError) return "CONNECTION";
  if (err instanceof Anthropic.APIError) return err.status === 401 ? "INVALID_API_KEY" : "API_ERROR";
  return "UNKNOWN";
}

function retryDelayMs(err: unknown, attempt: number): number {
  const header = err instanceof Anthropic.APIError ? Number(err.headers?.get("retry-after")) : NaN;
  if (Number.isFinite(header) && header > 0) return header * 1000;
  return 500 * 2 ** attempt + Math.random() * 250;
}

/**
 * Call Claude and return validated JSON, or null when it fails.
 *
 * Temporary errors are retried up to twice. `timeoutMs` limits each attempt and `deadlineMs`
 * limits all attempts together, so callers stay inside the serverless time limit.
 *
 * `system` is sent with cache_control so repeated calls within ~5 min reuse
 * the cached prefix — meaningful savings when scoring multiple resumes
 * against the same JD/rubric.
 */
export async function callClaudeJson<T>(params: {
  system: string;
  user: string;
  maxTokens?: number;
  timeoutMs?: number;
  deadlineMs?: number;
  /** Return the checked value, or null to reject the answer (which counts as a temporary error). */
  validate?: (value: unknown) => T | null;
}): Promise<T | null> {
  const client = getClient();
  if (!client) return null;

  const { system, user, maxTokens = 4096, timeoutMs = 30_000, validate } = params;
  const deadline = Date.now() + (params.deadlineMs ?? timeoutMs);

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return null;
    try {
      const response = await client.messages.create(
        {
          model: MODEL,
          max_tokens: maxTokens,
          temperature: 0, // same resume in, same score out (as far as the model allows)
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: user }]
        },
        { timeout: Math.min(timeoutMs, remaining) }
      );

      const textBlock = response.content.find((c) => c.type === "text");
      if (response.stop_reason === "max_tokens" || !textBlock || textBlock.type !== "text") {
        throw new InvalidAiOutput();
      }

      // Strip ```json fences if Claude adds them
      const raw = textBlock.text.trim().replace(/^```json\s*/i, "").replace(/```\s*$/, "");
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new InvalidAiOutput();
      }
      const value = validate ? validate(parsed) : (parsed as T);
      if (value === null) throw new InvalidAiOutput();
      return value;
    } catch (err) {
      // Type and status only: messages can echo resume text.
      console.error("[Claude] call failed", {
        step: "AI_SCORING",
        attempt: attempt + 1,
        errorType: errorLabel(err),
        status: err instanceof Anthropic.APIError ? err.status : undefined
      });
      if (!isTemporary(err) || attempt === MAX_RETRIES) return null;
      const delay = retryDelayMs(err, attempt);
      if (Date.now() + delay >= deadline) return null;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return null;
}
