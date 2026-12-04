"use client";

import type { FormEvent } from "react";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { registerUser } from "@/features/auth/api/register";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";
import { registerSchema } from "@/core/validation/schemas/auth.schemas";
import { useErrorMessages } from "@/core/i18n/use-error-messages";

type Props = {
  onRegistered: (email: string) => void;
};

// Labels live in `auth.register.rules.<key>`.
const PASSWORD_RULES = [
  { key: "minLength", test: (value: string) => value.length >= 8 },
  { key: "uppercase", test: (value: string) => /[A-Z]/.test(value) },
  { key: "lowercase", test: (value: string) => /[a-z]/.test(value) },
  { key: "number", test: (value: string) => /[0-9]/.test(value) },
  { key: "symbol", test: (value: string) => /[@#$%^&+=!]/.test(value) },
] as const;

export function RegisterForm({ onRegistered }: Props) {
  const t = useTranslations("auth");
  const errors = useErrorMessages();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const showSlowHint = useSlowConnectionHint(pending);

  const passwordChecks = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ key: rule.key, label: t(`register.rules.${rule.key}`), valid: rule.test(password) })),
    [password, t],
  );
  const passwordScore = passwordChecks.filter((rule) => rule.valid).length;
  const strength = getPasswordStrength(password, passwordScore);
  const strengthLabel = t(`register.strength.${strength.level}`);
  const disabled = useMemo(
    () => !firstName.trim() || !lastName.trim() || !username.trim() || !email.trim() || !password.trim() || pending,
    [email, firstName, lastName, password, pending, username],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      username: username.trim(),
      email: email.trim(),
      password,
    });

    if (!parsed.success) {
      setError(errors.zod(parsed.error));
      return;
    }

    setPending(true);

    try {
      await registerUser(parsed.data);
      onRegistered(parsed.data.email);
    } catch (err) {
      setError(errors.api(err, t("register.error")));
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
      <div className="grid grid-cols-2 gap-2 md:gap-3">
        <Input
          autoComplete="given-name"
          hideLabel
          icon={<UserIcon />}
          inputClassName="text-[0.875rem] text-white placeholder:text-[#636c7a] md:text-[1.02rem]"
          label={t("fields.firstName")}
          onChange={(event) => setFirstName(event.target.value)}
          placeholder={t("fields.firstName")}
          value={firstName}
          wrapperClassName="h-12 rounded-xl border border-[#2a2f37] bg-[#0f1116] px-3 py-0 shadow-none transition focus-within:border-[#246f54] focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.18)] md:h-auto md:rounded-[1rem] md:px-4 md:py-[1.02rem] md:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] md:focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.24)]"
        />
        <Input
          autoComplete="family-name"
          hideLabel
          inputClassName="text-[0.875rem] text-white placeholder:text-[#636c7a] md:text-[1.02rem]"
          label={t("fields.lastName")}
          onChange={(event) => setLastName(event.target.value)}
          placeholder={t("fields.lastName")}
          value={lastName}
          wrapperClassName="h-12 rounded-xl border border-[#2a2f37] bg-[#0f1116] px-3 py-0 shadow-none transition focus-within:border-[#246f54] focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.18)] md:h-auto md:rounded-[1rem] md:px-4 md:py-[1.02rem] md:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] md:focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.24)]"
        />
      </div>
      <Input
        autoComplete="username"
        hideLabel
        icon={<UserIcon />}
        inputClassName="text-[0.875rem] text-white placeholder:text-[#636c7a] md:text-[1.02rem]"
        label={t("fields.username")}
        onChange={(event) => setUsername(event.target.value)}
        placeholder={t("fields.usernamePlaceholder")}
        value={username}
        wrapperClassName="h-12 rounded-xl border border-[#2a2f37] bg-[#0f1116] px-3 py-0 shadow-none transition focus-within:border-[#246f54] focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.18)] md:h-auto md:rounded-[1rem] md:px-4 md:py-[1.02rem] md:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] md:focus-within:shadow-[0_0_0_1px_rgba(25,195,125,0.24)]"
      />
      <Input
        autoComplete="email"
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
      <div className="space-y-2 md:space-y-3">
        <Input
          autoComplete="new-password"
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
        <div className="flex items-center justify-between gap-3 text-xs">
          <button
            className="font-medium text-[#77808d] transition hover:text-[#19c37d]"
            onClick={() => setShowPassword((value) => !value)}
            suppressHydrationWarning
            type="button"
          >
            {showPassword ? t("fields.hidePassword") : t("fields.showPassword")}
          </button>
          <span className={strength.badgeClass}>{strengthLabel}</span>
        </div>
        <div className="rounded-xl border border-[#232831] bg-[#11151b] px-3 py-2 shadow-none md:rounded-[1rem] md:px-4 md:py-3 md:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]">
          <div className="h-1 overflow-hidden rounded-full bg-[#1b2028] md:h-1.5">
            <div className={strength.barClass} style={{ width: `${strength.width}%` }} />
          </div>
          <p className="mt-2 text-[0.6875rem] leading-4 text-[#727986] md:mt-3 md:text-xs md:leading-5">
            {t("register.passwordHint")}
          </p>
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:mt-3 md:gap-2">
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
      </div>
      <Button
        block
        className="h-12 rounded-xl bg-[#19c37d] py-0 text-[0.875rem] font-bold text-[#07130d] shadow-none hover:bg-[#22d08a] disabled:bg-[#205c45] disabled:text-[#98bea9] md:h-[3.55rem] md:rounded-[1rem] md:py-4 md:text-[1.02rem] md:shadow-[0_18px_40px_rgba(25,195,125,0.2)]"
        disabled={disabled}
        icon={<ArrowRightIcon />}
        type="submit"
      >
        {pending ? t("register.submitting") : t("register.submit")}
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

function getPasswordStrength(password: string, score: number) {
  if (!password) {
    return {
      level: "pending" as const,
      width: 0,
      barClass: "h-full rounded-full bg-[#2d333d] transition-all",
      badgeClass: "rounded-full bg-[#1a1f27] px-3 py-1 text-[11px] font-semibold text-[#8b92a0]",
    };
  }

  if (score <= 2) {
    return {
      level: "weak" as const,
      width: 33,
      barClass: "h-full rounded-full bg-[#ef4444] transition-all",
      badgeClass: "rounded-full bg-[#31151b] px-3 py-1 text-[11px] font-semibold text-[#ff8ea5]",
    };
  }

  if (score <= 4) {
    return {
      level: "medium" as const,
      width: 66,
      barClass: "h-full rounded-full bg-[#f59e0b] transition-all",
      badgeClass: "rounded-full bg-[#35260f] px-3 py-1 text-[11px] font-semibold text-[#f9c46b]",
    };
  }

    return {
      level: "strong" as const,
      width: 100,
      barClass: "h-full rounded-full bg-[#19c37d] transition-all",
      badgeClass: "rounded-full bg-[#153225] px-3 py-1 text-[11px] font-semibold text-[#66f0b1]",
    };
  }

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24">
      <path
        d="M5 12.5 9.5 17 19 7"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3"
      />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24">
      <path
        d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-7 8a7 7 0 0 1 14 0"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.9"
      />
    </svg>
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
