const requestedModel = process.env.AI_MODEL?.trim();
const key = process.env.GEMINI_API_KEY;
const MAX_GENERATION_ATTEMPTS = 3;
const FREE_TIER_CANDIDATES = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-3.8-flash",
];

function codeFor(status) {
  if (status === 401 || status === 403) return "AUTHENTICATION";
  if (status === 404) return "MODEL_NOT_FOUND";
  if (status === 429) return "RATE_LIMIT";
  if (status >= 500) return "PROVIDER_UNAVAILABLE";
  return status === 400 ? "BAD_REQUEST" : "REQUEST_FAILED";
}

function modelId(name) { return String(name || "").replace(/^models\//, ""); }

async function listAvailableModels() {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
    headers: { "x-goog-api-key": key },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`LIST_${codeFor(response.status)}`);
  const body = await response.json();
  return (Array.isArray(body.models) ? body.models : [])
    .filter((item) => Array.isArray(item?.supportedGenerationMethods) && item.supportedGenerationMethods.includes("generateContent"))
    .map((item) => modelId(item.name));
}

async function generateProbe(model) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: "Reply with exactly OK." }] }],
      generationConfig: { maxOutputTokens: 8, temperature: 0 },
    }),
  });
  if (!response.ok) return { ok: false, code: codeFor(response.status) };
  const body = await response.json();
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
  return { ok: typeof text === "string" && text.length > 0, code: text ? "OK" : "EMPTY_RESPONSE" };
}

async function main() {
  if (!key) {
    console.error("GEMINI_MODEL_CHECK=FAIL CODE=KEY_MISSING");
    return 2;
  }
  try {
    const available = new Set(await listAvailableModels());
    const candidates = [...new Set([
      ...FREE_TIER_CANDIDATES,
      ...(requestedModel ? [requestedModel] : []),
    ])].filter((model) => available.has(model));
    if (candidates.length === 0) {
      console.error("GEMINI_MODEL_CHECK=FAIL CODE=NO_FREE_FLASH_MODEL");
      return 4;
    }
    let lastCode = "GENERATION_FAILED";
    for (const model of candidates.slice(0, MAX_GENERATION_ATTEMPTS)) {
      try {
        const probe = await generateProbe(model);
        if (probe.ok) {
          console.log(`GEMINI_MODEL_CHECK=PASS MODEL=${model} GENERATE_CONTENT=YES`);
          return 0;
        }
        lastCode = probe.code;
      } catch (error) {
        lastCode = error?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK";
      }
    }
    console.error(`GEMINI_MODEL_CHECK=FAIL CODE=${lastCode}`);
    return 5;
  } catch (error) {
    const code = String(error?.message || "").startsWith("LIST_") ? String(error.message) : error?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK";
    console.error(`GEMINI_MODEL_CHECK=FAIL CODE=${code}`);
    return 6;
  }
}

main().then((code) => { process.exitCode = code; }).catch(() => {
  console.error("GEMINI_MODEL_CHECK=FAIL CODE=RUNTIME");
  process.exitCode = 7;
});
