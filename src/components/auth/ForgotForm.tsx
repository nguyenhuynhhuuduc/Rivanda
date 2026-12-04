"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type AuthState } from "@/app/(auth)/actions";
import { inputCls, primaryBtnCls } from "./styles";
import type { Language } from "@/lib/i18n";
import { localizeMessage, t } from "@/lib/i18n";

export function ForgotForm({ language }: { language: Language }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(forgotPasswordAction, {});
  return (
    <form action={action} className="space-y-4">
      <label className="sr-only" htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required maxLength={255} autoComplete="email"
        placeholder={t(language, "auth.registeredEmail")} defaultValue={state.values?.email} className={inputCls} />
      {state.error && <p role="alert" className="text-sm text-danger">{localizeMessage(language, state.error)}</p>}
      <button disabled={pending} className={primaryBtnCls}>{pending ? t(language, "auth.sending") : t(language, "auth.sendLink")}</button>
    </form>
  );
}
