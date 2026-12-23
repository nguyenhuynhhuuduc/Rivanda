import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { createSession, getCurrentUser, SESSION_COOKIE } from "@/lib/auth";
import { appUrl, fetchProfile, isConfigured, isProvider } from "@/lib/oauth";
import { consumeOAuthFlowToken, OAUTH_COOKIE, readOAuthFlowDetailed, sessionFingerprint } from "@/lib/oauth-state";
import { authPersistenceEnabled, consumePersistentOAuthFlow } from "@/lib/auth-persistence";
import { reservePersistentRateLimit } from "@/lib/auth-persistence";
import { resolveClientIp } from "@/lib/client-ip";
import { safeNext } from "@/lib/url";
import { linkOAuthIdentity, loginWithOAuth, oauthIdentityBelongsTo, touchLogin } from "@/lib/users";
import { issueReauthGrant, REAUTH_COOKIE, sessionRegistryEnabled } from "@/lib/session-registry";
import { logActivity } from "@/lib/activity";

function diagnosticCode(error: unknown): string {
  const candidate = String((error as { code?: unknown })?.code ?? (error as { message?: unknown })?.message ?? "");
  return /^[A-Z][A-Z0-9_]{2,64}$/.test(candidate) ? candidate : "UNCLASSIFIED";
}

function diagnosticTable(error: unknown): string | undefined {
  const message = String((error as { sqlMessage?: unknown })?.sqlMessage ?? (error as { message?: unknown })?.message ?? "");
  const match = message.match(/Table '[^']*\.([A-Za-z0-9_]+)' doesn't exist/i);
  return match?.[1];
}

function diagnostic(correlationId: string, step: string, code = "OK", table?: string): void {
  const tablePart = table && /^[A-Za-z0-9_]{1,64}$/.test(table) ? ` table=${table}` : "";
  console.error(`[oauth-diagnostic] id=${correlationId} step=${step} code=${code}${tablePart}`);
}

function fail(code: string, next = "/", linking = false) {
  return NextResponse.redirect(new URL(`${linking ? "/account/security" : "/login"}?${new URLSearchParams({ error: code, next: safeNext(next) })}`, appUrl()));
}
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const correlationId = randomUUID();
  diagnostic(correlationId, "callback_received");
  diagnostic(correlationId, "runtime_auth_mode", `${authPersistenceEnabled() ? "PERSISTENCE_ENABLED" : "PERSISTENCE_DISABLED"}_${sessionRegistryEnabled() ? "REGISTRY_ENABLED" : "REGISTRY_DISABLED"}`);
  const { provider } = await ctx.params;
  if (!isProvider(provider)) return new Response("Not found", { status: 404 });
  if (authPersistenceEnabled()) {
    const rate = await reservePersistentRateLimit([{ operation: "oauth-callback-ip", key: resolveClientIp(req.headers), limit: 30, windowSeconds: 900 }]);
    if (!rate.ok) {
      diagnostic(correlationId, "callback_rate_limit", "RATE_LIMITED");
      return new Response("OAuth temporarily unavailable", { status: "unavailable" in rate ? 503 : 429 });
    }
    diagnostic(correlationId, "callback_rate_limit");
  }
  const jar = await cookies();
  const token = jar.get(OAUTH_COOKIE)?.value ?? "";
  const sp = req.nextUrl.searchParams;
  const flowRes = await readOAuthFlowDetailed(token, provider, sp.get("state") ?? "");
  if (!flowRes.ok) {
    diagnostic(correlationId, "flow_read", flowRes.reason === "expired" ? "FLOW_EXPIRED" : "FLOW_INVALID");
    jar.delete(OAUTH_COOKIE);
    return fail(flowRes.reason === "expired" ? "oauth_expired" : "oauth_failed");
  }
  diagnostic(correlationId, "flow_read");
  const flow = flowRes.flow;
  const linking = flow.userId !== null;
  const reauth = flow.purpose === "reauth";
  if (!isConfigured(provider)) {
    diagnostic(correlationId, "provider_config", "PROVIDER_UNAVAILABLE");
    return fail("provider_unavailable", flow.next, linking);
  }
  const user = await getCurrentUser();
  if (linking && (!user || user.id !== flow.userId || sessionFingerprint(jar.get(SESSION_COOKIE)?.value ?? "") !== flow.sessionHash)) {
    diagnostic(correlationId, "session_binding", "SESSION_BINDING_FAILED");
    jar.delete(OAUTH_COOKIE);
    return fail("link_session_changed", "/account/security");
  }
  const consumed = authPersistenceEnabled()
    ? await consumePersistentOAuthFlow({ state: flow.state, provider, purpose: flow.purpose, userId: flow.userId, sessionHash: flow.sessionHash })
    : consumeOAuthFlowToken(token);
  jar.delete(OAUTH_COOKIE);
  if (!consumed) {
    diagnostic(correlationId, "flow_consume", "FLOW_REPLAY_OR_MISMATCH");
    return fail("oauth_failed", flow.next, linking);
  }
  diagnostic(correlationId, "flow_consume");
  // A session opened in another tab must never be silently switched to a different account.
  if (!linking && user) return NextResponse.redirect(new URL(flow.next, appUrl()));
  const oauthError = sp.get("error");
  const code = sp.get("code");
  if (oauthError) {
    const cancelled = oauthError === "access_denied" || sp.get("error_reason") === "user_denied";
    diagnostic(correlationId, "provider_callback", cancelled ? "PROVIDER_CANCELLED" : "PROVIDER_ERROR");
    return fail(cancelled ? "oauth_cancelled" : "oauth_failed", flow.next, linking);
  }
  if (!code) {
    diagnostic(correlationId, "provider_callback", "AUTH_CODE_MISSING");
    return fail("oauth_cancelled", flow.next, linking);
  }
  if (code.length > 4096) {
    diagnostic(correlationId, "provider_callback", "AUTH_CODE_INVALID");
    return fail("oauth_failed", flow.next, linking);
  }
  try {
    diagnostic(correlationId, "token_exchange_start");
    const profile = await fetchProfile(provider, code, flow.verifier, flow.nonce);
    diagnostic(correlationId, "profile_validated");
    if (linking) {
       if (reauth) {
         if (!(await oauthIdentityBelongsTo(user!.id, provider, profile.id))) return fail("oauth_reauth_failed", flow.next, true);
         const sessionId = await (await import("@/lib/auth")).getCurrentSessionId();
         if (!sessionId) return fail("oauth_reauth_failed", flow.next, true);
         const grant = await issueReauthGrant(user!.id, sessionId, flow.reauthPurpose ?? "oauth_unlink");
         jar.set(REAUTH_COOKIE, grant, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/account/security", maxAge: 300 });
         return NextResponse.redirect(new URL("/account/security?reauth=1", appUrl()));
       }
       const result = await linkOAuthIdentity(user!.id, provider, profile);
      if (!result.ok) {
        diagnostic(correlationId, "identity_link", result.reason.toUpperCase());
        return fail(result.reason, flow.next, true);
      }
      await logActivity({ userId: user!.id, action: "security.oauth_linked", detail: provider });
      diagnostic(correlationId, "identity_linked");
      return NextResponse.redirect(new URL("/account/security?linked=1", appUrl()));
    }
    const result = await loginWithOAuth(provider, profile);
    if (!result.ok) {
      diagnostic(correlationId, "oauth_login_rejected", result.reason.toUpperCase());
      return fail(result.reason, flow.next);
    }
    diagnostic(correlationId, "oauth_login_resolved");
    await touchLogin(result.user.id);
    await logActivity({ userId: result.user.id, action: "security.login_succeeded", detail: provider });
    diagnostic(correlationId, "session_create_start", sessionRegistryEnabled() ? "REGISTRY_ENABLED" : "REGISTRY_DISABLED");
    await createSession(result.user.id, result.user.passwordHash, provider);
    diagnostic(correlationId, "session_created");
    diagnostic(correlationId, "callback_redirect");
    return NextResponse.redirect(new URL(flow.next, appUrl()));
  } catch (err) {
    // Never log codes, tokens, provider response bodies or fetch URLs.
    diagnostic(correlationId, "callback_exception", diagnosticCode(err), diagnosticTable(err));
    return fail("oauth_failed", flow.next, linking);
  }
}
