"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { ApiError } from "@/lib/api/problem-details";
import { useErrorMessages } from "@/core/i18n/use-error-messages";
import { confirmAccountDeletion } from "@/features/account-deletion/api/confirm-deletion";
import { resendAccountDeletion } from "@/features/account-deletion/api/resend-deletion";
import type { DeletionChallenge, DeletionPending } from "@/features/account-deletion/types";

type Timers = { expiresAt: number; resendAt: number; resendsRemaining: number };

const NO_ACTIVE = new Set(["ACCOUNT_DELETION_NO_ACTIVE_CHALLENGE", "NO_ACTIVE_CHALLENGE"]);

/**
 * ADR-0060 D4. The OTP screen: 6-digit code, resend with cadence/countdown, and
 * an expiry countdown. A wrong code shows the remaining attempts; 0 attempts or
 * "no active challenge" restarts the flow.
 */
export function DeletionCodeScreen({
  challenge,
  onPending,
  onRestart,
  onClose,
}: {
  challenge: DeletionChallenge;
  onPending: (pending: DeletionPending) => void;
  onRestart: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("settings.dangerZone");
  const errors = useErrorMessages();
  const [code, setCode] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timers, setTimers] = useState<Timers>(() => timersFrom(challenge));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const expiresRemaining = Math.max(0, Math.ceil((timers.expiresAt - now) / 1000));
  const resendRemaining = Math.max(0, Math.ceil((timers.resendAt - now) / 1000));
  const expired = expiresRemaining === 0;
  const canResend = resendRemaining === 0 && timers.resendsRemaining > 0 && !resending && !confirming;
  const codeValid = /^\d{6}$/.test(code);

  async function handleConfirm() {
    if (!codeValid || confirming) return;
    setError(null);
    setConfirming(true);
    try {
      const pending = await confirmAccountDeletion(code);
      onPending(pending);
    } catch (err) {
      if (err instanceof ApiError) {
        const errorCode = err.problem?.errorCode;
        if (err.status === 400 && errorCode === "ACCOUNT_DELETION_CODE_INVALID") {
          const left = attemptsRemaining(err);
          if (left !== null && left <= 0) {
            onRestart();
            return;
          }
          setCode("");
          setError(t("code.attemptsLeft", { count: String(left ?? 0) }));
          return;
        }
        if (err.status === 409 && errorCode && NO_ACTIVE.has(errorCode)) {
          onRestart();
          return;
        }
      }
      setError(errors.api(err, t("errors.generic")));
    } finally {
      setConfirming(false);
    }
  }

  async function handleResend() {
    if (!canResend) return;
    setError(null);
    setResending(true);
    try {
      const next = await resendAccountDeletion();
      setTimers(timersFrom(next));
      setCode("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        onRestart();
        return;
      }
      setError(errors.api(err, t("errors.generic")));
    } finally {
      setResending(false);
    }
  }

  return (
    <Modal
      onClose={confirming ? undefined : onClose}
      overlayClassName="z-[70] bg-neutral-950/70 backdrop-blur-sm"
      panelClassName="max-w-[400px] rounded-2xl border border-neutral-800 bg-neutral-900 p-6 text-neutral-50 shadow-sm"
      panelTestId="delete-account-code-dialog"
    >
      <div className="space-y-5">
        <div className="space-y-2 pr-8">
          <h2 className="text-base font-semibold text-neutral-50">{t("code.title")}</h2>
          <p className="text-sm leading-6 text-neutral-400">
            {t("code.subtitle", { email: challenge.maskedEmail })}
          </p>
        </div>

        <ProblemAlert message={error} />

        <Input
          autoComplete="one-time-code"
          data-testid="delete-account-code-input"
          hideLabel
          inputClassName="tracking-[0.5em] text-center text-lg"
          inputMode="numeric"
          label={t("code.inputLabel")}
          maxLength={6}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="••••••"
          value={code}
          wrapperClassName="bg-neutral-950"
        />

        <p className="text-center text-xs text-neutral-500" data-testid="deletion-code-expiry">
          {expired ? t("code.expired") : t("code.expiresIn", { time: formatMMSS(expiresRemaining) })}
        </p>

        <Button
          block
          data-testid="delete-account-code-submit"
          disabled={!codeValid || confirming || expired}
          onClick={() => void handleConfirm()}
          type="button"
          variant="danger"
        >
          {confirming ? t("code.submitting") : t("code.submit")}
        </Button>

        <div className="text-center text-xs text-neutral-400">
          {canResend ? (
            <button
              className="font-medium text-neutral-200 underline-offset-2 hover:underline"
              data-testid="delete-account-resend"
              onClick={() => void handleResend()}
              type="button"
            >
              {resending ? t("code.resending") : t("code.resend")}
            </button>
          ) : timers.resendsRemaining > 0 ? (
            <span>{t("code.resendIn", { seconds: String(resendRemaining) })}</span>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

function timersFrom(challenge: DeletionChallenge): Timers {
  const base = Date.now();
  return {
    expiresAt: base + challenge.expiresInSeconds * 1000,
    resendAt: base + challenge.resendAvailableInSeconds * 1000,
    resendsRemaining: challenge.resendsRemaining,
  };
}

function attemptsRemaining(err: ApiError): number | null {
  const issues = err.problem?.errors ?? [];
  for (const issue of issues) {
    const text = typeof issue === "string" ? issue : (issue.message ?? "");
    const match = /attemptsRemaining\s*=\s*(\d+)/i.exec(text);
    if (match) return Number(match[1]);
  }
  return null;
}

function formatMMSS(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
