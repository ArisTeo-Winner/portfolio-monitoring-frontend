"use client";

import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, MailWarning, X } from "lucide-react";
import { ApiError } from "@/lib/api/problem-details";
import { useErrorMessages } from "@/core/i18n/use-error-messages";
import { resendEmailVerification, verifyEmailCode } from "@/features/auth/api/verify-email";

const CODE_LENGTH = 6;
const RESEND_COOLDOWN_S = 60;

// Shown by the shell while `GET /users/me` reports emailVerified === false.
// Not a wall: the user can dismiss it for the session and keep using the app
// (contract: no gate). `onVerified` lets the shell refetch the profile so the
// banner disappears once the code is accepted.
export function EmailVerificationBanner({
  email,
  onVerified,
}: {
  email: string;
  onVerified: () => void;
}) {
  const t = useTranslations("auth.verifyEmail");
  const errorMessages = useErrorMessages();
  const locale = useLocale() as "es" | "en";

  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [success, setSuccess] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Resend cooldown tick.
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (expanded) inputRef.current?.focus();
  }, [expanded]);

  if (dismissed) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== CODE_LENGTH || pending) return;
    setPending(true);
    setError(null);
    setResent(false);
    try {
      const result = await verifyEmailCode(code);
      if (result === "invalid") {
        setError(t("invalid"));
        return;
      }
      setSuccess(true);
      // Let the shell refetch the profile; this banner unmounts once the
      // backend reports emailVerified = true.
      onVerified();
    } catch (err) {
      setError(errorMessages.api(err, t("error")));
    } finally {
      setPending(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || pending) return;
    setError(null);
    setResent(false);
    try {
      await resendEmailVerification(locale);
      setResent(true);
      setCooldown(RESEND_COOLDOWN_S);
    } catch (err) {
      // 429 carries the backend's Retry-After — honour it over the default 60s.
      if (err instanceof ApiError && err.status === 429) {
        setCooldown(err.retryAfterSeconds && err.retryAfterSeconds > 0 ? err.retryAfterSeconds : RESEND_COOLDOWN_S);
      }
      setError(errorMessages.api(err, t("error")));
    }
  }

  const containerClass =
    "border-b border-[#2a2411] bg-gradient-to-r from-[#1c1708] to-[#141206]";

  if (success) {
    return (
      <div className={containerClass} data-testid="email-verify-banner">
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-3 py-2.5 md:px-6 lg:px-8">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-emerald-300">{t("successTitle")}</p>
            <p className="truncate text-xs text-emerald-200/70">{t("successBody")}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass} data-testid="email-verify-banner">
      <div className="mx-auto max-w-[1440px] px-3 py-2.5 md:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <MailWarning className="h-5 w-5 shrink-0 text-amber-400" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-amber-200">{t("bannerTitle")}</p>
            <p className="truncate text-xs text-amber-100/70">{t("bannerBody", { email })}</p>
          </div>
          {!expanded ? (
            <button
              className="inline-flex h-8 shrink-0 items-center rounded-lg bg-amber-400 px-3 text-xs font-bold text-[#17130a] transition hover:bg-amber-300"
              data-testid="email-verify-cta"
              onClick={() => setExpanded(true)}
              type="button"
            >
              {t("verifyCta")}
            </button>
          ) : null}
          <button
            aria-label={t("dismiss")}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-200/60 transition hover:bg-amber-400/10 hover:text-amber-200"
            onClick={() => setDismissed(true)}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {expanded ? (
          <form className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start" onSubmit={handleSubmit}>
            <div className="flex-1">
              <label className="sr-only" htmlFor="email-verify-code">
                {t("codeLabel")}
              </label>
              <input
                autoComplete="one-time-code"
                className="h-11 w-full rounded-xl border border-[#3a3118] bg-[#0f0d07] px-4 text-center text-lg font-semibold tracking-[0.5em] tabular-nums text-amber-50 outline-none transition placeholder:tracking-normal placeholder:text-[#6b5f3a] focus:border-amber-400 sm:w-44"
                data-testid="email-verify-code-input"
                id="email-verify-code"
                inputMode="numeric"
                maxLength={CODE_LENGTH}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH));
                  if (error) setError(null);
                }}
                pattern="\d{6}"
                placeholder="000000"
                ref={inputRef}
                value={code}
              />
              <p className="mt-1 text-[11px] text-amber-100/50">{t("hint")}</p>
              {error ? (
                <p className="mt-1 text-[11px] font-medium text-rose-400" role="alert">
                  {error}
                </p>
              ) : null}
              {resent && !error ? (
                <p className="mt-1 text-[11px] font-medium text-emerald-400" role="status">
                  {t("resent")}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                className="inline-flex h-11 items-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-[#17130a] transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-amber-400/40"
                data-testid="email-verify-submit"
                disabled={code.length !== CODE_LENGTH || pending}
                type="submit"
              >
                {pending ? t("submitting") : t("submit")}
              </button>
              <button
                className="inline-flex h-11 items-center rounded-xl px-3 text-xs font-medium text-amber-200/80 transition hover:text-amber-100 disabled:cursor-not-allowed disabled:text-amber-200/40"
                data-testid="email-verify-resend"
                disabled={cooldown > 0 || pending}
                onClick={() => void handleResend()}
                type="button"
              >
                {cooldown > 0 ? t("resendIn", { seconds: String(cooldown) }) : t("resend")}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
