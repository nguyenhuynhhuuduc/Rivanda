"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type AuthState } from "@/app/(auth)/actions";
import { PasswordField } from "./PasswordField";
import { inputCls, linkCls, primaryBtnCls } from "./styles";
import type { Language } from "@/lib/i18n";
import { localizeMessage, t } from "@/lib/i18n";

export function LoginForm({ next, initialError, language }: { next: string; initialError?: string; language: Language }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(loginAction, {});
  const error = localizeMessage(language, state.error ?? initialError);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />

      <div>
        <label className="sr-only" htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          required
          maxLength={255}
          autoComplete="email"
          placeholder={t(language, "auth.email")}
          defaultValue={state.values?.email}
          className={inputCls}
        />
      </div>

      <PasswordField autoComplete="current-password" language={language} />
      <p className="text-right text-sm">
        <Link href="/forgot-password" className={linkCls}>{t(language, "auth.forgot")}</Link>
      </p>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <button disabled={pending} className={primaryBtnCls}>
        {pending ? t(language, "auth.loggingIn") : t(language, "auth.loginTitle")}
      </button>

      <p className="text-center text-sm text-muted">
        {t(language, "auth.noAccount")} {" "}
        <Link href={`/register?next=${encodeURIComponent(next)}`} className={linkCls}>
          {t(language, "nav.register")}
        </Link>
      </p>
    </form>
  );
}
