"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { useErrorMessages } from "@/core/i18n/use-error-messages";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";
import { confirmAccountDeletionLink } from "@/features/account-deletion/api/confirm-deletion-link";
import { teardownAfterDeletion } from "@/features/account-deletion/lib/teardown";
import { DeletionScheduledNotice } from "@/features/account-deletion/components/deletion-scheduled-notice";
import type { DeletionPending } from "@/features/account-deletion/types";

/**
 * ADR-0060 D5 (step 5). Confirms the deletion from the email link. The token is
 * read on the client and stripped from the URL at once; confirmation fires ONLY
 * on an explicit click, never on load (email scanners prefetch links).
 */
export function ConfirmDeletionLinkForm() {
  const t = useTranslations("settings.dangerZone.confirmLink");
  const errors = useErrorMessages();
  const [token, setToken] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [scheduled, setScheduled] = useState<DeletionPending | null>(null);
  const showSlow = useSlowConnectionHint(pending);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(value);
    if (window.location.search) {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  async function handleConfirm() {
    if (!token || pending) return;
    setError(null);
    setPending(true);
    try {
      const result = await confirmAccountDeletionLink(token);
      if (result.status === "invalid") {
        setInvalid(true);
        return;
      }
      teardownAfterDeletion();
      setScheduled(result.pending);
    } catch (err) {
      setError(errors.api(err, t("error")));
    } finally {
      setPending(false);
    }
  }

  if (scheduled) {
    return <DeletionScheduledNotice pending={scheduled} />;
  }

  if (invalid || token === "") {
    return (
      <div className="space-y-5 text-center" data-testid="confirm-deletion-invalid">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-white">{t("invalidTitle")}</h2>
          <p className="text-sm leading-relaxed text-[#8f98a6]">
            {token === "" ? t("missingTokenBody") : t("invalidBody")}
          </p>
        </div>
        <Link
          className="inline-flex h-12 items-center justify-center rounded-xl bg-neutral-800 px-6 text-sm font-semibold text-neutral-100 transition hover:bg-neutral-700"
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
        className="rounded-xl border border-[#4b1d28] bg-[#241217] px-3 py-2 text-left text-[0.8125rem] text-[#ff8ea5] shadow-none md:px-4 md:py-3 md:text-sm"
        message={error}
      />
      <Button
        block
        className="h-12 rounded-xl"
        data-testid="confirm-deletion-submit"
        disabled={pending || token === null}
        onClick={() => void handleConfirm()}
        type="button"
        variant="danger"
      >
        {pending ? t("submitting") : t("submit")}
      </Button>
      {showSlow ? (
        <p className="text-center text-[0.75rem] font-medium text-[#8896a8]" role="status">
          {t("slowConnection")}
        </p>
      ) : null}
    </div>
  );
}
