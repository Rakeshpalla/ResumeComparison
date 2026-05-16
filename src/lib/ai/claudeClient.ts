import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-haiku-4-5";

let _client: Anthropic | null = null;

function getClient(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  if (!_client) _client = new Anthropic({ apiKey: key });
  return _client;
}

export function isClaudeEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/**
 * Call Claude and return parsed JSON. Returns null on any failure so callers
 * can transparently fall back to rule-based scoring.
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
}): Promise<T | null> {
  const client = getClient();
  if (!client) return null;

  const { system, user, maxTokens = 4096, timeoutMs = 30_000 } = params;

  try {
    const callPromise = client.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      system: [
        {
          type: "text",
          text: system,
          cache_control: { type: "ephemeral" }
        }
      ],
      messages: [{ role: "user", content: user }]
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Claude timeout")), timeoutMs)
    );

    const response = await Promise.race([callPromise, timeoutPromise]);

    const textBlock = response.content.find((c) => c.type === "text");
    if (!textBlock || textBlock.type !== "text") return null;

    // Strip ```json fences if Claude adds them
    const raw = textBlock.text.trim().replace(/^```json\s*/i, "").replace(/```\s*$/, "");
    return JSON.parse(raw) as T;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Claude] call failed:", msg.slice(0, 200));
    return null;
  }
}
