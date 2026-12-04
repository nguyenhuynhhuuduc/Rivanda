"use client";

import { useActionState } from "react";
import { resetPasswordAction, type AuthState } from "@/app/(auth)/actions";
import { PasswordField } from "./PasswordField";
import { primaryBtnCls } from "./styles";
import type { Language } from "@/lib/i18n";
import { localizeMessage, t } from "@/lib/i18n";

export function ResetForm({ token, language }: { token: string; language: Language }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(resetPasswordAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <PasswordField placeholder={t(language, "auth.newPassword")} autoComplete="new-password" minLength={8} language={language} />
      <PasswordField name="confirm" placeholder={t(language, "auth.confirmNewPassword")} autoComplete="new-password" minLength={8} language={language} />
      {state.error && <p role="alert" className="text-sm text-danger">{localizeMessage(language, state.error)}</p>}
      <button disabled={pending} className={primaryBtnCls}>{pending ? t(language, "auth.saving") : t(language, "auth.resetTitle")}</button>
    </form>
  );
}
