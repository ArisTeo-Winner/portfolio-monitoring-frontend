"use client";

import type { FormEvent } from "react";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { requestPasswordReset } from "@/features/auth/api/forgot-password";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";
import { forgotPasswordSchema } from "@/core/validation/schemas/auth.schemas";
import { useErrorMessages } from "@/core/i18n/use-error-messages";

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const errors = useErrorMessages();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const showSlowHint = useSlowConnectionHint(pending);

  const disabled = useMemo(() => !email.trim() || pending, [email, pending]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = forgotPasswordSchema.safeParse({ email: email.trim() });
    if (!parsed.success) {
      setError(errors.zod(parsed.error));
      return;
    }

    setPending(true);
    try {
      await requestPasswordReset({ email: parsed.data.email, locale });
      setSent(true);
    } catch (err) {
      setError(errors.api(err, t("forgot.error")));
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-5 text-center" data-testid="forgot-success">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#17392b] text-[#34d399]">
          <CheckCircleIcon />
        </span>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-white">{t("forgot.successTitle")}</h2>
          <p className="text-sm leading-relaxed text-[#8f98a6]">{t("forgot.successBody")}</p>
        </div>
        <Link
          className="inline-flex text-sm font-medium text-[#8896a8] transition hover:text-[#19c37d]"
          href="/login"
        >
          {t("forgot.backToLogin")}
        </Link>
      </div>
    );
  }

  return (
    <form className="space-y-3 md:space-y-4" noValidate onSubmit={handleSubmit}>
      <ProblemAlert
        className="rounded-xl border border-[#4b1d28] bg-[#241217] px-3 py-2 text-[0.8125rem] text-[#ff8ea5] shadow-none md:rounded-[1rem] md:px-4 md:py-3 md:text-sm"
        message={error}
      />
      <Input
        autoComplete="email"
        data-testid="forgot-email-input"
        hideLabel
        icon={<MailIcon />}
        inputClassName="text-[0.875rem] text-white placeholder:text-[#636c7a] md:text-[1.02rem]"
        label={t("fields.email")}
        onChange={(event) => setEmail(event.target.value)}
        placeholder={t("fields.emailPlaceholder")}
        type="email"
        value={email}
        wrapperClassName="h-12 rounded-xl border border-[#2a2f37] bg-[#0f1116] px-3 py-0 shadow-none transition focus-within:border-[#246f54] focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.18)] md:h-auto md:rounded-[1rem] md:px-4 md:py-[1.02rem] md:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] md:focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.24)]"
      />
      <Button
        block
        className="h-12 rounded-xl bg-[#19c37d] py-0 text-[0.875rem] font-bold text-[#07130d] shadow-none hover:bg-[#22d08a] disabled:bg-[#205c45] disabled:text-[#98bea9] md:h-[3.55rem] md:rounded-[1rem] md:py-4 md:text-[1.02rem] md:shadow-[0_18px_40px_rgba(25,195,125,0.2)]"
        data-testid="forgot-submit"
        disabled={disabled}
        icon={<ArrowRightIcon />}
        type="submit"
      >
        {pending ? t("forgot.submitting") : t("forgot.submit")}
      </Button>
      <div className="flex justify-center pt-1">
        <Link
          className="text-[0.75rem] font-medium text-[#8896a8] transition hover:text-[#19c37d]"
          href="/login"
        >
          {t("forgot.backToLogin")}
        </Link>
      </div>
      {showSlowHint ? (
        <p className="flex items-center justify-center gap-2 text-center text-[0.75rem] font-medium text-[#8896a8]" role="status">
          <SpinnerIcon />
          {t("slowConnection")}
        </p>
      ) : null}
    </form>
  );
}

function MailIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24">
      <path
        d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9Zm1.7.1 6.1 4.7a.35.35 0 0 0 .4 0l6.1-4.7"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.9"
      />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24">
      <path
        d="M5 12h13m-4-4 4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function CheckCircleIcon() {
  return (
    <svg aria-hidden="true" className="h-6 w-6" viewBox="0 0 24 24">
      <path
        d="m8 12.5 2.5 2.5 5.5-6"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.6" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg aria-hidden="true" className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
    </svg>
  );
}
