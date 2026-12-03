import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { isProvider, type Provider } from "./oauth";
import { safeNext } from "./url";
import { authPersistenceEnabled, persistOAuthFlow } from "./auth-persistence";
import { runtimeCookieName } from "./runtime";

export const OAUTH_COOKIE = runtimeCookieName("oauth_flow");
export const oauthCookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 };
export type ReauthPurpose = "oauth_unlink" | "password_initialize";
export type OAuthStartPurpose = "link" | ReauthPurpose;
type Flow = { provider: Provider; state: string; next: string; verifier: string; nonce: string; userId: string | null; sessionHash: string | null; purpose: "login" | "link" | "reauth"; reauthPurpose: ReauthPurpose | null };
function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET chưa hợp lệ.");
  return createHash("sha256").update("oauth-flow-v1\0" + secret).digest();
}
export const sessionFingerprint = (session: string) => createHash("sha256").update(session).digest("hex");

function csrfKey(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET chưa hợp lệ.");
  return secret;
}

export function oauthStartCsrfToken(session: string, provider: Provider, purpose: OAuthStartPurpose): string {
  return createHmac("sha256", csrfKey()).update(`oauth-start-v1\0${provider}\0${purpose}\0${session}`).digest("base64url");
}

export function verifyOAuthStartCsrfToken(token: string, session: string, provider: Provider, purpose: OAuthStartPurpose): boolean {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const expected = oauthStartCsrfToken(session, provider, purpose);
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

type ReplayStore = typeof globalThis & {
  __theliemsOAuthReplay?: Map<string, number>;
};

const replayStore = globalThis as ReplayStore;

/**
 * Consume a callback cookie once per process. The signed cookie remains the
 * authority; this small cache closes the concurrent double-callback window in
 * one instance. Multi-instance replay protection still needs persistent state.
 */
export function consumeOAuthFlowToken(token: string, now = Date.now()): boolean {
  if (!token || token.length > 4096 || token.split(".").length !== 3) return false;
  const entries = (replayStore.__theliemsOAuthReplay ??= new Map());
  for (const [fingerprint, expiresAt] of entries) {
    if (expiresAt <= now) entries.delete(fingerprint);
  }
  const fingerprint = createHash("sha256").update(token).digest("hex");
  if (entries.has(fingerprint)) return false;
  entries.set(fingerprint, now + 10 * 60 * 1000);
  if (entries.size > 4096) {
    const oldest = entries.keys().next().value as string | undefined;
    if (oldest) entries.delete(oldest);
  }
  return true;
}

export async function createOAuthFlow(provider: Provider, next: string, account?: { id: string; session: string; purpose?: "link" | "reauth"; reauthPurpose?: ReauthPurpose }) {
  const flow: Flow = { provider, next: safeNext(next), state: randomBytes(32).toString("hex"), verifier: randomBytes(32).toString("base64url"), nonce: randomBytes(32).toString("hex"), userId: account?.id ?? null, sessionHash: account ? sessionFingerprint(account.session) : null, purpose: account?.purpose ?? (account ? "link" : "login"), reauthPurpose: account?.purpose === "reauth" ? (account.reauthPurpose ?? "oauth_unlink") : null };
  const token = await new SignJWT(flow).setProtectedHeader({ alg: "HS256" }).setAudience("oauth-flow-v1").setIssuedAt().setExpirationTime("10m").sign(key());
  if (authPersistenceEnabled()) {
    await persistOAuthFlow({ state: flow.state, provider, userId: flow.userId, sessionHash: flow.sessionHash, purpose: flow.purpose });
  }
  return { flow, token };
}

export type OAuthFlowReadResult =
  | { ok: true; flow: Flow }
  | { ok: false; reason: "expired" | "invalid" };

export async function readOAuthFlowDetailed(
  token: string,
  provider: Provider,
  state: string,
): Promise<OAuthFlowReadResult> {
  if (!token) return { ok: false, reason: "invalid" };
  try {
    const { payload: p } = await jwtVerify(token, key(), { algorithms: ["HS256"], audience: "oauth-flow-v1", maxTokenAge: "10m" });
    if (!isProvider(String(p.provider)) || p.provider !== provider || typeof p.state !== "string" || !/^[a-f0-9]{64}$/.test(p.state) || !/^[a-f0-9]{64}$/.test(state) || !timingSafeEqual(Buffer.from(p.state), Buffer.from(state))) return { ok: false, reason: "invalid" };
    if (typeof p.verifier !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(p.verifier) || typeof p.nonce !== "string" || !/^[a-f0-9]{64}$/.test(p.nonce) || typeof p.next !== "string") return { ok: false, reason: "invalid" };
    if (p.userId !== null && (typeof p.userId !== "string" || !/^[a-f0-9-]{36}$/i.test(p.userId) || typeof p.sessionHash !== "string" || !/^[a-f0-9]{64}$/.test(p.sessionHash))) return { ok: false, reason: "invalid" };
    if (p.userId === null && p.sessionHash !== null) return { ok: false, reason: "invalid" };
    const purpose = p.purpose === "reauth" || p.purpose === "link" || p.purpose === "login" ? p.purpose : (p.userId ? "link" : "login");
    return {
      ok: true,
      flow: { provider, state, next: safeNext(p.next), verifier: p.verifier, nonce: p.nonce, userId: p.userId as string | null, sessionHash: p.sessionHash as string | null, purpose, reauthPurpose: p.reauthPurpose === "password_initialize" || p.reauthPurpose === "oauth_unlink" ? p.reauthPurpose : null },
    };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "ERR_JWT_EXPIRED") return { ok: false, reason: "expired" };
    return { ok: false, reason: "invalid" };
  }
}

export async function readOAuthFlow(token: string, provider: Provider, state: string): Promise<Flow | null> {
  const res = await readOAuthFlowDetailed(token, provider, state);
  return res.ok ? res.flow : null;
}
