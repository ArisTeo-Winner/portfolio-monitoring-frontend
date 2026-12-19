"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ApiError } from "@/lib/api/problem-details";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { resetPassword } from "@/features/auth/api/reset-password";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";
import { resetPasswordSchema } from "@/core/validation/schemas/auth.schemas";
import { useErrorMessages } from "@/core/i18n/use-error-messages";

// Same live checklist as the register form (labels in `auth.register.rules.*`).
const PASSWORD_RULES = [
  { key: "minLength", test: (value: string) => value.length >= 8 },
  { key: "uppercase", test: (value: string) => /[A-Z]/.test(value) },
  { key: "lowercase", test: (value: string) => /[a-z]/.test(value) },
  { key: "number", test: (value: string) => /[0-9]/.test(value) },
  { key: "symbol", test: (value: string) => /[@#$%^&+=!]/.test(value) },
] as const;

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const errors = useErrorMessages();
  // null = not read yet; "" = link had no token.
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [done, setDone] = useState(false);
  const showSlowHint = useSlowConnectionHint(pending);

  // Read the token on the client only, then strip it from the URL right away so
  // it never lingers in history, the address bar, referrers or server logs.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(value);
    if (window.location.search) {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const passwordChecks = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ key: rule.key, label: t(`register.rules.${rule.key}`), valid: rule.test(password) })),
    [password, t],
  );
  const disabled = useMemo(() => !password.trim() || pending || !token, [password, pending, token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!token) {
      return;
    }

    const parsed = resetPasswordSchema.safeParse({ password });
    if (!parsed.success) {
      setError(errors.zod(parsed.error));
      return;
    }

    setPending(true);
    try {
      await resetPassword({ token, newPassword: parsed.data.password });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.problem?.errorCode === "PASSWORD_RESET_TOKEN_INVALID") {
        setTokenInvalid(true);
        return;
      }
      setError(errors.api(err, t("reset.error")));
    } finally {
      setPending(false);
    }
  }

  // Success: every session was revoked, so the only way forward is a fresh login.
  if (done) {
    return (
      <div className="space-y-5 text-center" data-testid="reset-success">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#17392b] text-[#34d399]">
          <CheckCircleIcon />
        </span>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-white">{t("reset.successTitle")}</h2>
          <p className="text-sm leading-relaxed text-[#8f98a6]">{t("reset.successBody")}</p>
        </div>
        <Button
          block
          className="h-12 rounded-xl bg-[#19c37d] py-0 text-[0.875rem] font-bold text-[#07130d] shadow-none hover:bg-[#22d08a] md:h-[3.55rem] md:rounded-[1rem] md:text-[1.02rem]"
          onClick={() => router.replace("/login")}
          type="button"
        >
          {t("reset.goToLogin")}
        </Button>
      </div>
    );
  }

  // The link is unusable: missing token, or the backend rejected it as
  // invalid/expired/used. Offer a fresh request rather than a dead form.
  if (tokenInvalid || token === "") {
    return (
      <div className="space-y-5 text-center" data-testid="reset-token-invalid">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#30191d] text-[#ea3943]">
          <AlertIcon />
        </span>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-white">{t("reset.tokenInvalidTitle")}</h2>
          <p className="text-sm leading-relaxed text-[#8f98a6]">
            {token === "" ? t("reset.missingTokenBody") : t("reset.tokenInvalidBody")}
          </p>
        </div>
        <Link
          className="inline-flex h-12 items-center justify-center rounded-xl bg-[#19c37d] px-6 text-[0.875rem] font-bold text-[#07130d] transition hover:bg-[#22d08a]"
          href="/forgot-password"
        >
          {t("reset.requestNewLink")}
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
        autoComplete="new-password"
        data-testid="reset-password-input"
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
      <div className="flex justify-end">
        <button
          className="text-[0.75rem] font-medium text-[#8896a8] transition hover:text-[#19c37d]"
          onClick={() => setShowPassword((value) => !value)}
          suppressHydrationWarning
          type="button"
        >
          {showPassword ? t("fields.hidePassword") : t("fields.showPassword")}
        </button>
      </div>
      <div className="rounded-xl border border-[#232831] bg-[#11151b] px-3 py-2 shadow-none md:rounded-[1rem] md:px-4 md:py-3">
        <p className="text-[0.6875rem] leading-4 text-[#727986] md:text-xs md:leading-5">{t("register.passwordHint")}</p>
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:gap-2">
          {passwordChecks.map((rule) => (
            <div className="flex items-center gap-2 text-[0.6875rem] md:gap-2.5 md:text-xs" key={rule.key}>
              <span
                className={
                  rule.valid
                    ? "flex h-4 w-4 items-center justify-center rounded-full bg-[#17392b] text-[9px] font-bold text-[#34d399] md:h-[1.125rem] md:w-[1.125rem] md:text-[10px]"
                    : "flex h-4 w-4 items-center justify-center rounded-full bg-[#1d2128] text-[9px] font-bold text-[#7b8390] md:h-[1.125rem] md:w-[1.125rem] md:text-[10px]"
                }
              >
                {rule.valid ? <CheckIcon className="h-2.5 w-2.5" /> : "-"}
              </span>
              <span className={rule.valid ? "text-[#b8e8d1]" : "text-[#818896]"}>{rule.label}</span>
            </div>
          ))}
        </div>
      </div>
      <Button
        block
        className="h-12 rounded-xl bg-[#19c37d] py-0 text-[0.875rem] font-bold text-[#07130d] shadow-none hover:bg-[#22d08a] disabled:bg-[#205c45] disabled:text-[#98bea9] md:h-[3.55rem] md:rounded-[1rem] md:py-4 md:text-[1.02rem] md:shadow-[0_18px_40px_rgba(25,195,125,0.2)]"
        data-testid="reset-submit"
        disabled={disabled}
        icon={<ArrowRightIcon />}
        type="submit"
      >
        {pending ? t("reset.submitting") : t("reset.submit")}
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

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24">
      <path d="M5 12.5 9.5 17 19 7" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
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
      <path d="M5 12h13m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

function CheckCircleIcon() {
  return (
    <svg aria-hidden="true" className="h-6 w-6" viewBox="0 0 24 24">
      <path d="m8 12.5 2.5 2.5 5.5-6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.6" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg aria-hidden="true" className="h-6 w-6" viewBox="0 0 24 24">
      <path d="M12 8v5m0 3h.01" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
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
