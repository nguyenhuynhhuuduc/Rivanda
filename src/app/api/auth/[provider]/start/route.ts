import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSessionId, getCurrentUser, SESSION_COOKIE } from "@/lib/auth";
import { appUrl, authorizeUrl, isConfigured, isProvider } from "@/lib/oauth";
import { createOAuthFlow, OAUTH_COOKIE, oauthCookieOptions, verifyOAuthStartCsrfToken, type OAuthStartPurpose } from "@/lib/oauth-state";
import { safeNext } from "@/lib/url";
import { authPersistenceEnabled, reservePersistentRateLimit } from "@/lib/auth-persistence";
import { resolveClientIp } from "@/lib/client-ip";
import { randomUUID } from "node:crypto";

function startDiagnostic(id: string, provider: string, step: string, code = "OK"): void {
  if (!isProvider(provider)) return;
  console.error(`[oauth-start-diagnostic] id=${id} provider=${provider} step=${step} code=${code}`);
}

function sameOriginPost(req: NextRequest): boolean {
  const expected = appUrl();
  const origin = req.headers.get("origin");
  if (origin !== null) return origin === expected;
  const referer = req.headers.get("referer");
  if (!referer) return false;
  try { return new URL(referer).origin === expected; } catch { return false; }
}

function safeFetchMetadata(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && !["same-origin", "same-site", "none"].includes(site)) return false;
  const mode = req.headers.get("sec-fetch-mode");
  return !mode || mode === "navigate";
}

async function start(req: NextRequest, ctx: { params: Promise<{ provider: string }> }, linking: boolean) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) return new Response("Not found", { status: 404 });
  const diagnosticId = randomUUID();
  const reauth = linking && req.nextUrl.searchParams.get("reauth") === "1";
  const reauthPurpose = req.nextUrl.searchParams.get("purpose") === "password_initialize" ? "password_initialize" as const : "oauth_unlink" as const;
  const expectedCsrfPurpose: OAuthStartPurpose = reauth ? reauthPurpose : "link";
  // Linking is a deliberate same-origin POST from Security, never a login-side email merge.
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const noTrustedOriginOrReferer = (origin === null || origin === "null") && referer === null;
  let csrfValid = false;
  let csrfPresent = false;
  if (linking && req.method === "POST" && noTrustedOriginOrReferer) {
    try {
      const session = await getCurrentSessionId();
      const form = await req.formData();
      const csrf = form.get("csrf");
      if (typeof csrf !== "string" || csrf.length === 0) {
        csrfPresent = false;
        csrfValid = false;
      } else if (!session) {
        csrfPresent = true;
        csrfValid = false;
      } else {
        csrfPresent = true;
        csrfValid = verifyOAuthStartCsrfToken(csrf, session, provider, expectedCsrfPurpose);
      }
    } catch {
      csrfValid = false;
    }
  }
  if (linking && req.method === "POST") {
    const fetchSite = req.headers.get("sec-fetch-site");
    const fetchMode = req.headers.get("sec-fetch-mode");
    startDiagnostic(
      diagnosticId,
      provider,
      "request_observed",
      [
        `method=${req.method}`,
        `origin=${origin === null ? "missing" : origin === "null" ? "null" : "present"}`,
        `origin_match=${origin === null ? "n/a" : (origin === appUrl() ? "yes" : "no")}`,
        `origin_host=${origin ? (() => { try { return new URL(origin).host; } catch { return "invalid"; } })() : "missing"}`,
        `app_host=${new URL(appUrl()).host}`,
        `referer=${referer === null ? "missing" : "present"}`,
        `csrf=${noTrustedOriginOrReferer ? (csrfValid ? "valid" : csrfPresent ? "invalid" : "missing") : "not_required"}`,
        `content_type=${req.headers.get("content-type")?.startsWith("multipart/form-data") ? "multipart" : req.headers.get("content-type") ? "other" : "missing"}`,
        `fetch_site=${fetchSite ?? "missing"}`,
        `fetch_mode=${fetchMode ?? "missing"}`,
      ].join(";"),
    );
  }
  if (linking && !sameOriginPost(req) && !csrfValid) {
    startDiagnostic(diagnosticId, provider, "request_guard", "ORIGIN_OR_REFERER_MISMATCH");
    return new Response("Forbidden", { status: 403 });
  }
  if (linking && !safeFetchMetadata(req)) {
    startDiagnostic(diagnosticId, provider, "request_guard", "FETCH_METADATA_MISMATCH");
    return new Response("Forbidden", { status: 403 });
  }
  const next = linking ? "/account/security" : safeNext(req.nextUrl.searchParams.get("next"));
  const user = await getCurrentUser();
  if (linking && !user) return NextResponse.redirect(new URL("/login?next=%2Faccount%2Fsecurity", appUrl()), 303);
  if (!linking && user) return NextResponse.redirect(new URL(next, appUrl()));
  const jar = await cookies();
  const session = jar.get(SESSION_COOKIE)?.value;
  if (linking && !session) {
    startDiagnostic(diagnosticId, provider, "session_guard", "SESSION_COOKIE_MISSING");
    return new Response("Forbidden", { status: 403 });
  }
  if (!isConfigured(provider)) {
    return NextResponse.redirect(new URL(`${linking ? "/account/security" : "/login"}?${new URLSearchParams({ error: "provider_unavailable", next })}`, appUrl()), 303);
  }
  if (authPersistenceEnabled()) {
    const rate = await reservePersistentRateLimit([{ operation: "oauth-initiate-ip", key: resolveClientIp(req.headers), limit: 30, windowSeconds: 900 }]);
    if (!rate.ok) return new Response("OAuth temporarily unavailable", { status: "unavailable" in rate ? 503 : 429 });
  }
  const { flow, token } = await createOAuthFlow(provider, next, linking ? { id: user!.id, session: session!, purpose: reauth ? "reauth" : "link", reauthPurpose } : undefined);
  jar.set(OAUTH_COOKIE, token, oauthCookieOptions);
  startDiagnostic(diagnosticId, provider, "flow_created", reauth ? `REAUTH_${reauthPurpose.toUpperCase()}` : linking ? "LINK" : "LOGIN");
  return NextResponse.redirect(authorizeUrl(provider, flow.state, provider === "google" ? createHash("sha256").update(flow.verifier).digest("base64url") : undefined, flow.nonce), 303);
}
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) { return start(req, ctx, false); }
export async function POST(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) { return start(req, ctx, true); }
