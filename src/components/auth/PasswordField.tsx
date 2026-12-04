"use client";

import { useState } from "react";
import { inputCls } from "./styles";
import type { Language } from "@/lib/i18n";

type Props = {
  id?: string;
  name?: string;
  placeholder?: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  language?: Language;
};

export function PasswordField({
  id,
  name = "password",
  placeholder,
  autoComplete,
  minLength,
  value,
  onChange,
  onBlur,
  disabled,
  invalid,
  describedBy,
  language = "vi",
}: Props) {
  const [show, setShow] = useState(false);
  const fieldId = id ?? name;
  const controlled = value !== undefined;
  const fieldLabel = placeholder ?? (language === "en" ? "Password" : "Mật khẩu");
  const visibleLabel = language === "en" ? "Show" : "Hiện";
  const hiddenLabel = language === "en" ? "Hide" : "Ẩn";

  return (
    <div className="relative">
      <label className="sr-only" htmlFor={fieldId}>
        {fieldLabel}
      </label>
      <input
        id={fieldId}
        name={name}
        type={show ? "text" : "password"}
        required
        minLength={minLength}
        maxLength={128}
        autoComplete={autoComplete}
        placeholder={fieldLabel}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        {...(controlled ? { value, onChange: (e) => onChange?.(e.target.value) } : {})}
        onBlur={onBlur}
        className={`${inputCls} pr-12 ${invalid ? "border-danger focus:border-danger" : ""}`}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        disabled={disabled}
        aria-label={show ? `${hiddenLabel} ${fieldLabel.toLowerCase()}` : `${visibleLabel} ${fieldLabel.toLowerCase()}`}
        aria-pressed={show}
        className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-muted transition hover:text-fg disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {show ? (
            <>
              <path d="M3 3l18 18" />
              <path d="M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 8.5 4 9.5 6-.4.8-1.3 2.1-2.6 3.3M6.6 7.6C4.6 9 3.3 10.9 2.5 12c1 2 4.5 6 9.5 6 1.5 0 2.8-.4 4-.9" />
              <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
            </>
          ) : (
            <>
              <path d="M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
