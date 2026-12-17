"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { verifyEmailLink } from "@/features/auth/api/verify-email-link";
import { readSession } from "@/features/auth/lib/session";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";
import { useErrorMessages } from "@/core/i18n/use-error-messages";

export function VerifyEmailLinkForm() {
  const t = useTranslations("auth.verifyLink");
  const router = useRouter();
  const errors = useErrorMessages();
  // null = not read yet; "" = link carried no token.
  const [token, setToken] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [done, setDone] = useState(false);
  // Whether a session already exists in this browser (link opened while logged
  // in). Verifying never logs the user in, so this only steers the success CTA.
  const [hasSession, setHasSession] = useState(false);
  const showSlowHint = useSlowConnectionHint(pending);

  // Read the token on the client only, then strip it from the URL right away so
  // it never lingers in history, the address bar, referrers or server logs.
  // We deliberately do NOT auto-verify: email security scanners prefetch links
  // and would burn the single-use token before the user ever clicks.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(value);
    if (window.location.search) {
      history.replaceState(null, "", window.location.pathname);
    }
    setHasSession(Boolean(readSession().accessToken));
  }, []);

  async function handleVerify() {
    if (!token || pending) {
      return;
    }
    setError(null);
    setPending(true);
    try {
      const result = await verifyEmailLink(token);
      if (result === "invalid") {
        setTokenInvalid(true);
        return;
      }
      setDone(true);
    } catch (err) {
      setError(errors.api(err, t("error")));
    } finally {
      setPending(false);
    }
  }

  // Success. Verification does not establish a session: send a logged-in user to
  // the dashboard, otherwise to login.
  if (done) {
    return (
      <div className="space-y-5 text-center" data-testid="verify-link-success">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#17392b] text-[#34d399]">
          <CheckCircleIcon />
        </span>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-white">{t("successTitle")}</h2>
          <p className="text-sm leading-relaxed text-[#8f98a6]">{t("successBody")}</p>
        </div>
        <Button
          block
          className="h-12 rounded-xl bg-[#19c37d] py-0 text-[0.875rem] font-bold text-[#07130d] shadow-none hover:bg-[#22d08a] md:h-[3.55rem] md:rounded-[1rem] md:text-[1.02rem]"
          onClick={() => router.replace(hasSession ? "/dashboard" : "/login")}
          type="button"
        >
          {hasSession ? t("goToDashboard") : t("goToLogin")}
        </Button>
      </div>
    );
  }

  // The link is unusable: missing token, or the backend rejected it as
  // invalid / expired / already used.
  if (tokenInvalid || token === "") {
    return (
      <div className="space-y-5 text-center" data-testid="verify-link-invalid">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#30191d] text-[#ea3943]">
          <AlertIcon />
        </span>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-white">{t("invalidTitle")}</h2>
          <p className="text-sm leading-relaxed text-[#8f98a6]">
            {token === "" ? t("missingTokenBody") : t("invalidBody")}
          </p>
        </div>
        <Link
          className="inline-flex h-12 items-center justify-center rounded-xl bg-[#19c37d] px-6 text-[0.875rem] font-bold text-[#07130d] transition hover:bg-[#22d08a]"
          href="/login"
        >
          {t("goToLogin")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-center">
      <ProblemAlert
        className="rounded-xl border border-[#4b1d28] bg-[#241217] px-3 py-2 text-left text-[0.8125rem] text-[#ff8ea5] shadow-none md:rounded-[1rem] md:px-4 md:py-3 md:text-sm"
        message={error}
      />
      <Button
        block
        className="h-12 rounded-xl bg-[#19c37d] py-0 text-[0.875rem] font-bold text-[#07130d] shadow-none hover:bg-[#22d08a] disabled:bg-[#205c45] disabled:text-[#98bea9] md:h-[3.55rem] md:rounded-[1rem] md:py-4 md:text-[1.02rem] md:shadow-[0_18px_40px_rgba(25,195,125,0.2)]"
        data-testid="verify-link-submit"
        disabled={pending || token === null}
        icon={<ArrowRightIcon />}
        onClick={() => void handleVerify()}
        type="button"
      >
        {pending ? t("submitting") : t("submit")}
      </Button>
      {showSlowHint ? (
        <p className="flex items-center justify-center gap-2 text-center text-[0.75rem] font-medium text-[#8896a8]" role="status">
          <SpinnerIcon />
          {t("slowConnection")}
        </p>
      ) : null}
    </div>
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
