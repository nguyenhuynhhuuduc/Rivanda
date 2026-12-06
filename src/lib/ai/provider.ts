import { aiConfig, aiReadiness, type AiConfig, type AiProviderName } from "./config";

export type AiSource = { title: string; href: string; kind: string };
export type AiCompletion = { text: string; provider: AiProviderName; model: string };

const TIMEOUT_MS = 15_000;

function abortAfter(ms: number): AbortSignal {
  return AbortSignal.timeout ? AbortSignal.timeout(ms) : (() => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  })();
}

function safeError(status: number): Error {
  if (status === 401 || status === 403) return new Error("AI_PROVIDER_AUTH");
  if (status === 429) return new Error("AI_PROVIDER_RATE_LIMIT");
  if (status === 400) return new Error("AI_PROVIDER_BAD_REQUEST");
  if (status === 404) return new Error("AI_PROVIDER_MODEL_NOT_FOUND");
  if (status >= 500) return new Error("AI_PROVIDER_UNAVAILABLE");
  return new Error("AI_PROVIDER_REQUEST_FAILED");
}

function providerFailure(provider: AiProviderName, model: string, status: number): Error {
  const error = safeError(status);
  console.warn("[ai-provider] request_failed", { provider, model, status, code: error.message });
  return error;
}

function transportFailure(provider: AiProviderName, model: string, error: unknown): Error {
  const code = error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")
    ? "AI_PROVIDER_TIMEOUT"
    : "AI_PROVIDER_NETWORK";
  console.warn("[ai-provider] transport_failed", { provider, model, code });
  return new Error(code);
}

async function generateGemini(prompt: string, model: string, maxOutputTokens: number): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("AI_PROVIDER_NOT_CONFIGURED");
  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      signal: abortAfter(TIMEOUT_MS),
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens, temperature: 0.2 },
      }),
    });
  } catch (error) { throw transportFailure("gemini", model, error); }
  if (!response.ok) throw providerFailure("gemini", model, response.status);
  const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
  if (!text) throw new Error("AI_PROVIDER_EMPTY_RESPONSE");
  return text;
}

async function generateOpenAi(prompt: string, model: string, maxOutputTokens: number): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("AI_PROVIDER_NOT_CONFIGURED");
  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: abortAfter(TIMEOUT_MS),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, input: prompt, max_output_tokens: maxOutputTokens }),
    });
  } catch (error) { throw transportFailure("openai", model, error); }
  if (!response.ok) throw providerFailure("openai", model, response.status);
  const data = await response.json() as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> };
  const text = data.output_text?.trim() || data.output?.flatMap((item) => item.content ?? []).map((part) => part.text ?? "").join("").trim();
  if (!text) throw new Error("AI_PROVIDER_EMPTY_RESPONSE");
  return text;
}

export async function completeWithProvider(prompt: string, configured?: AiConfig): Promise<AiCompletion> {
  const config = configured ?? aiConfig();
  const readiness = aiReadiness(config);
  if (!readiness.ready) throw new Error(readiness.reason === "disabled" ? "AI_DISABLED" : "AI_PROVIDER_NOT_CONFIGURED");
  const text = config.provider === "gemini"
    ? await generateGemini(prompt, config.model, config.maxOutputTokens)
    : await generateOpenAi(prompt, config.model, config.maxOutputTokens);
  return { text, provider: config.provider, model: config.model };
}
