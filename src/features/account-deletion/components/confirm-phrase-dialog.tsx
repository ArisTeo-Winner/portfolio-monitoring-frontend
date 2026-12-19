"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { ApiError } from "@/lib/api/problem-details";
import { useErrorMessages } from "@/core/i18n/use-error-messages";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";
import { requestAccountDeletion } from "@/features/account-deletion/api/request-deletion";
import type { DeletionChallenge } from "@/features/account-deletion/types";

/**
 * ADR-0060 D3. The deliberate gesture: the destructive button stays disabled
 * until the user types the exact locale-specific phrase. On success it starts
 * the challenge (OTP email) and hands the challenge metadata up.
 */
export function ConfirmPhraseDialog({
  onClose,
  onChallenge,
}: {
  onClose: () => void;
  onChallenge: (challenge: DeletionChallenge) => void;
}) {
  const t = useTranslations("settings.dangerZone");
  const locale = useLocale();
  const errors = useErrorMessages();
  const phrase = t("phrase");
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showSlow = useSlowConnectionHint(pending);
  const matches = value === phrase;

  async function handleSubmit() {
    if (!matches || pending) return;
    setError(null);
    setPending(true);
    try {
      const challenge = await requestAccountDeletion(phrase, locale);
      onChallenge(challenge);
    } catch (err) {
      setError(mapError(err));
    } finally {
      setPending(false);
    }
  }

  function mapError(err: unknown): string {
    if (err instanceof ApiError && err.status === 409) {
      if (err.problem?.errorCode === "EMAIL_NOT_VERIFIED") return t("errors.emailNotVerified");
      return t("errors.invalidState");
    }
    return errors.api(err, t("errors.generic"));
  }

  return (
    <Modal
      onClose={pending ? undefined : onClose}
      overlayClassName="z-[70] bg-neutral-950/70 backdrop-blur-sm"
      panelClassName="max-w-[400px] rounded-2xl border border-neutral-800 bg-neutral-900 p-6 text-neutral-50 shadow-sm"
      panelTestId="delete-account-phrase-dialog"
    >
      <div className="space-y-5">
        <div className="space-y-2 pr-8">
          <h2 className="text-base font-semibold text-neutral-50">{t("dialog.title")}</h2>
          <p className="text-sm leading-6 text-neutral-400">{t("dialog.body")}</p>
        </div>

        <ProblemAlert message={error} />

        <div className="space-y-2">
          <p className="text-sm text-neutral-300">{t("dialog.prompt", { phrase })}</p>
          <Input
            autoComplete="off"
            data-testid="delete-account-phrase-input"
            hideLabel
            label={t("dialog.inputLabel")}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder={phrase}
            value={value}
            wrapperClassName="bg-neutral-950"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button disabled={pending} onClick={onClose} type="button" variant="secondary">
            {t("dialog.cancel")}
          </Button>
          <Button
            data-testid="delete-account-phrase-submit"
            disabled={!matches || pending}
            onClick={() => void handleSubmit()}
            type="button"
            variant="danger"
          >
            {pending ? t("dialog.submitting") : t("dialog.submit")}
          </Button>
        </div>

        {showSlow ? (
          <p className="text-center text-xs font-medium text-neutral-400" role="status">
            {t("code.slowConnection")}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
