import { PasswordInput } from "@/components/site/PasswordInput";
import { btnPrimary } from "@/components/ui/kit";
import { getCurrentSessionId, requireUser } from "@/lib/auth";
import { findUserById, linkedOAuthProviders } from "@/lib/users";
import { isConfigured } from "@/lib/oauth";
import { errorMessage } from "@/app/(auth)/error-messages";
import { changePasswordAction, revokeAllSessionsAction, revokeOtherSessionsAction, revokeSessionAction, unlinkOAuthAction } from "../actions";
import { listSessions, sessionRegistryEnabled } from "@/lib/session-registry";
import { listUserActivity } from "@/lib/activity";
import { oauthStartCsrfToken } from "@/lib/oauth-state";
import { getLanguage } from "@/lib/i18n-server";
import { t } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bảo mật" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; linked?: string; reauth?: string }> }) {
  const user = await requireUser("/account/security");
  const language = await getLanguage();
  const registry = sessionRegistryEnabled();
  const currentSessionPromise = getCurrentSessionId();
  const [sp, db, providers, currentSession, sessions, activity] = await Promise.all([
    searchParams, findUserById(user.id), linkedOAuthProviders(user.id), currentSessionPromise,
    registry ? currentSessionPromise.then(sid => listSessions(user.id, sid ?? undefined)) : Promise.resolve([]),
    listUserActivity(user.id, 12).catch(() => []),
  ]);
  const hasPassword = !!db?.passwordHash;
  const googleLinkCsrf = currentSession ? oauthStartCsrfToken(currentSession, "google", "link") : "";
  const facebookLinkCsrf = currentSession ? oauthStartCsrfToken(currentSession, "facebook", "link") : "";
  const googleUnlinkReauthCsrf = currentSession ? oauthStartCsrfToken(currentSession, "google", "oauth_unlink") : "";
  const facebookUnlinkReauthCsrf = currentSession ? oauthStartCsrfToken(currentSession, "facebook", "oauth_unlink") : "";
  const googlePasswordCsrf = currentSession ? oauthStartCsrfToken(currentSession, "google", "password_initialize") : "";
  const facebookPasswordCsrf = currentSession ? oauthStartCsrfToken(currentSession, "facebook", "password_initialize") : "";
  return (
    <div className="max-w-md">
      <h2 className="font-display text-2xl font-bold">{t(language, "security.title")}</h2>
      <p className="mt-1 text-sm text-muted">{hasPassword ? t(language, "security.changePassword") : t(language, "security.oauthOnly")}</p>
      <p className="mt-3 rounded-md border border-line px-4 py-3 text-sm">Email: <strong>{user.email}</strong> · {db?.emailVerifiedAt ? <span className="text-success">{t(language, "security.verified")}</span> : <span className="text-muted">{t(language, "security.unverified")}</span>}</p>
      {sp.ok && <p role="status" className="mt-4 rounded-md bg-card px-4 py-3 text-sm">{sp.ok}</p>}
      {sp.error && <p role="alert" className="mt-4 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">{errorMessage(sp.error) ?? sp.error}</p>}
      {sp.linked === "1" && <p role="status" className="mt-4 text-sm text-success">{t(language, "security.linked")}</p>}
      {!hasPassword && <p className="mt-3 text-xs text-muted">{t(language, "security.oauthHint")}</p>}
      <form action={changePasswordAction} className="mt-6 space-y-4">
        {hasPassword && <PasswordInput name="current" label={tr(language,"Mật khẩu hiện tại","Current password")} autoComplete="current-password" />}
        <PasswordInput name="password" label={tr(language,"Mật khẩu mới (ít nhất 8 ký tự)","New password (at least 8 characters)")} autoComplete="new-password" />
        <PasswordInput name="confirm" label={tr(language,"Nhập lại mật khẩu mới","Confirm new password")} autoComplete="new-password" />
        <button className={btnPrimary}>{t(language, "security.savePassword")}</button>
      </form>
      {!hasPassword && <div className="mt-3 flex flex-wrap gap-2">{(["google", "facebook"] as const).filter(provider => providers.includes(provider)).map(provider => <form key={provider} method="post" action={`/api/auth/${provider}/start?reauth=1&purpose=password_initialize`}><input type="hidden" name="csrf" value={provider === "google" ? googlePasswordCsrf : facebookPasswordCsrf} /><button className="rounded-md border border-line px-3 py-2 text-xs">{tr(language,"Xác thực lại bằng","Re-authenticate with")} {provider === "google" ? "Google" : "Facebook"} {tr(language,"để đặt mật khẩu","to set a password")}</button></form>)}</div>}
      <section className="mt-10 border-t border-line pt-6" aria-labelledby="linked-accounts">
        <h3 id="linked-accounts" className="text-lg font-semibold">{t(language, "security.linkedAccounts")}</h3>
        <p className="mt-2 text-sm text-muted">{tr(language,"Liên kết Google và Facebook với cùng hồ sơ này. Email trùng không tự tạo liên kết; bạn sẽ xác nhận tài khoản tại nhà cung cấp.","Link Google and Facebook to this profile. Matching emails do not link automatically; confirm with the provider.")}</p>
        <div className="mt-4 space-y-3">
          {(["google", "facebook"] as const).map(provider => {
            const label = provider === "google" ? "Google" : "Facebook";
            const linked = providers.includes(provider);
            return <div key={provider} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-4">
              <span className="text-sm font-medium">{label}{linked ? ` · ${tr(language,"Đã liên kết","Linked")}` : ""}</span>
              {!linked && <form method="post" action={`/api/auth/${provider}/start`}><input type="hidden" name="csrf" value={provider === "google" ? googleLinkCsrf : facebookLinkCsrf} />
                <button className={`${btnPrimary} disabled:cursor-not-allowed disabled:opacity-50`} disabled={!isConfigured(provider)}>{tr(language,"Liên kết","Link")} {label}</button>
                {!isConfigured(provider) && <p className="mt-2 text-xs text-muted">{tr(language,"Chưa được cấu hình.","Not configured.")}</p>}
              </form>}
              {linked && <div className="flex flex-wrap gap-2">{hasPassword ? <form action={unlinkOAuthAction.bind(null, provider)}><input type="password" name="current" aria-label={tr(language,"Mật khẩu hiện tại","Current password")} placeholder={tr(language,"Mật khẩu hiện tại","Current password")} className="rounded-md border border-line bg-transparent px-3 py-2 text-xs" required /><button className="rounded-md border border-line px-3 py-2 text-xs">{tr(language,"Hủy liên kết","Unlink")}</button></form> : <><form method="post" action={`/api/auth/${provider}/start?reauth=1`}><input type="hidden" name="csrf" value={provider === "google" ? googleUnlinkReauthCsrf : facebookUnlinkReauthCsrf} /><button className="rounded-md border border-line px-3 py-2 text-xs">{tr(language,"Xác thực lại","Re-authenticate")}</button></form>{sp.linked === "1" || sp.reauth === "1" ? <form action={unlinkOAuthAction.bind(null, provider)}><button className="rounded-md border border-line px-3 py-2 text-xs">{tr(language,"Hủy liên kết","Unlink")}</button></form> : null}</>}</div>}
            </div>;
          })}
        </div>
      </section>
      <section className="mt-10 border-t border-line pt-6" aria-labelledby="sessions">
        <div className="flex items-center justify-between gap-3"><h3 id="sessions" className="text-lg font-semibold">{t(language, "security.sessions")}</h3>{registry && <div className="flex gap-2"><form action={revokeOtherSessionsAction}><button className="rounded-md border border-line px-3 py-2 text-xs">{tr(language,"Đăng xuất thiết bị khác","Log out other devices")}</button></form><form action={revokeAllSessionsAction}><button className="rounded-md bg-danger/10 px-3 py-2 text-xs text-danger">{tr(language,"Đăng xuất tất cả","Log out everywhere")}</button></form></div>}</div>
        {!registry ? <p className="mt-3 text-sm text-muted">{tr(language,"Tính năng quản lý phiên sẽ khả dụng khi Session Registry được bật trên môi trường QA/triển khai.","Session management will be available when Session Registry is enabled in QA/deployment.")}</p> : <div className="mt-4 space-y-3">{sessions.length === 0 ? <p className="text-sm text-muted">{tr(language,"Chưa có phiên nào.","No sessions yet.")}</p> : sessions.map(s => <div key={s.digest} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-4"><div><p className="text-sm font-medium">{s.userAgent ? s.userAgent.slice(0, 90) : tr(language,"Trình duyệt không xác định","Unknown browser")}{s.isCurrent && <span className="ml-2 text-success">· {tr(language,"Phiên hiện tại","Current session")}</span>}</p><p className="mt-1 text-xs text-muted">{tr(language,"Đăng nhập","Signed in")} {new Date(s.createdAt).toLocaleString(language === "en" ? "en-US" : "vi-VN")} · {tr(language,"Hoạt động","Active")} {new Date(s.lastActiveAt).toLocaleString(language === "en" ? "en-US" : "vi-VN")}</p></div>{!s.isCurrent && !s.revokedAt && <form action={revokeSessionAction.bind(null, s.digest)}><button className="rounded-md border border-line px-3 py-2 text-xs">{tr(language,"Đăng xuất","Log out")}</button></form>}</div>)}</div>}
      </section>
      <section className="mt-10 border-t border-line pt-6" aria-labelledby="security-activity"><h3 id="security-activity" className="text-lg font-semibold">{t(language, "security.activity")}</h3>{activity.length === 0 ? <p className="mt-3 text-sm text-muted">{language === "en" ? "No activity yet." : "Chưa có hoạt động."}</p> : <ul className="mt-4 space-y-2">{activity.map(item => <li key={item.id} className="rounded-md border border-line px-3 py-2 text-sm"><span>{item.action}</span><span className="ml-2 text-xs text-muted">{new Date(item.createdAt).toLocaleString(language === "en" ? "en-US" : "vi-VN")}</span></li>)}</ul>}</section>
    </div>
  );
}
