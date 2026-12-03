import { isIP } from "node:net";

type HeaderReader = { get(name: string): string | null };

function cleanIp(value: string | null): string | null {
  const candidate = (value ?? "").trim().replace(/^\[|\]$/g, "");
  return candidate && isIP(candidate) ? candidate : null;
}

/**
 * Railway documents X-Real-IP as the client address supplied by its edge.
 * It is intentionally opt-in so a direct deployment never trusts spoofable
 * forwarding headers by accident. Local development may opt into `local`.
 */
export function resolveClientIp(headers: HeaderReader): string {
  const mode = (process.env.TRUSTED_PROXY ?? "none").trim().toLowerCase();
  if (mode === "railway") return cleanIp(headers.get("x-real-ip")) ?? "unknown";
  if (mode === "local") {
    return cleanIp(headers.get("x-real-ip"))
      ?? cleanIp(headers.get("x-forwarded-for")?.split(",")[0] ?? null)
      ?? "unknown";
  }
  return "unknown";
}
