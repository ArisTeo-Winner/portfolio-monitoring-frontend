"use client";

import type { FormEvent } from "react";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { login } from "@/features/auth/api/login";
import { ApiError } from "@/lib/api/problem-details";
import { persistSession } from "@/features/auth/lib/session";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";
import { loginSchema } from "@/core/validation/schemas/auth.schemas";
import { useErrorMessages } from "@/core/i18n/use-error-messages";

type Props = {
  initialEmail?: string;
};

export function LoginForm({ initialEmail = "" }: Props) {
  const router = useRouter();
  const t = useTranslations("auth");
  const errors = useErrorMessages();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showSlowHint = useSlowConnectionHint(pending);

  const disabled = useMemo(() => !email.trim() || !password.trim() || pending, [email, password, pending]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      setError(errors.zod(parsed.error));
      return;
    }

    setPending(true);

    try {
      const accessToken = await login(parsed.data);
      persistSession(accessToken);
      router.push("/portfolio");
      router.refresh();
    } catch (err) {
      // ADR-0060 D7: a login attempt on an account in the deletion grace window
      // returns 403 ACCOUNT_DELETION_PENDING — show the "revisa tu correo para
      // cancelar" notice rather than the generic permission error.
      if (err instanceof ApiError && err.status === 403 && err.problem?.errorCode === "ACCOUNT_DELETION_PENDING") {
        setError(t("deletionPending.message"));
      } else {
        setError(errors.api(err, t("login.error")));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-3 md:space-y-4" noValidate onSubmit={handleSubmit}>
      <ProblemAlert
        className="rounded-xl border border-[#4b1d28] bg-[#241217] px-3 py-2 text-[0.8125rem] text-[#ff8ea5] shadow-none md:rounded-[1rem] md:px-4 md:py-3 md:text-sm"
        message={error}
      />
      <Input
        autoComplete="email"
        data-testid="email-input"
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
      <Input
        autoComplete="current-password"
        data-testid="password-input"
        hideLabel
        icon={<LockIcon />}
        inputClassName="text-[0.875rem] text-white placeholder:text-[#636c7a] md:text-[1.02rem]"
        label={t("fields.password")}
        onChange={(event) => setPassword(event.target.value)}
        placeholder=".............."
        type={showPassword ? "text" : "password"}
        value={password}
        wrapperClassName="h-12 rounded-xl border border-[#2a2f37] bg-[#0f1116] px-3 py-0 shadow-none transition focus-within:border-[#246f54] focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.18)] md:h-auto md:rounded-[1rem] md:px-4 md:py-[1.02rem] md:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] md:focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.24)]"
      />
      <div className="flex items-center justify-between gap-3">
        <Link
          className="text-[0.75rem] font-medium text-[#8896a8] transition hover:text-[#19c37d]"
          data-testid="forgot-password-link"
          href="/forgot-password"
        >
          {t("login.forgotPassword")}
        </Link>
        <button
          className="text-[0.75rem] font-medium text-[#8896a8] transition hover:text-[#19c37d]"
          onClick={() => setShowPassword((value) => !value)}
          suppressHydrationWarning
          type="button"
        >
          {showPassword ? t("fields.hidePassword") : t("fields.showPassword")}
        </button>
      </div>
      <Button
        block
        className="h-12 rounded-xl bg-[#19c37d] py-0 text-[0.875rem] font-bold text-[#07130d] shadow-none hover:bg-[#22d08a] disabled:bg-[#205c45] disabled:text-[#98bea9] md:h-[3.55rem] md:rounded-[1rem] md:py-4 md:text-[1.02rem] md:shadow-[0_18px_40px_rgba(25,195,125,0.2)]"
        data-testid="submit-login"
        disabled={disabled}
        icon={<ArrowRightIcon />}
        type="submit"
      >
        {pending ? t("login.submitting") : t("login.submit")}
      </Button>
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

function LockIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24">
      <path
        d="M7 10V8a5 5 0 1 1 10 0v2m-9 0h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z"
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

function SpinnerIcon() {
  return (
    <svg aria-hidden="true" className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
    </svg>
  );
}
