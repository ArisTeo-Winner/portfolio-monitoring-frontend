"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SettingsCard, SettingsHeader } from "@/components/settings/settings-layout";
import { getDeletionStatus } from "@/features/account-deletion/api/get-deletion-status";
import { teardownAfterDeletion } from "@/features/account-deletion/lib/teardown";
import { ConfirmPhraseDialog } from "@/features/account-deletion/components/confirm-phrase-dialog";
import { DeletionCodeScreen } from "@/features/account-deletion/components/deletion-code-screen";
import { DeletionScheduledNotice } from "@/features/account-deletion/components/deletion-scheduled-notice";
import type { DeletionChallenge, DeletionPending } from "@/features/account-deletion/types";

/**
 * ADR-0060 D1. Danger-zone controller mounted at the end of the account settings
 * page. Drives the whole flow: phrase gesture → OTP code → scheduled notice. On
 * mount it resumes an active OTP challenge if one exists. No network call runs on
 * mount beyond that read, and never on a bare render.
 */
export function DangerZoneCard() {
  const t = useTranslations("settings.dangerZone");
  const [phraseOpen, setPhraseOpen] = useState(false);
  const [challenge, setChallenge] = useState<DeletionChallenge | null>(null);
  const [pending, setPending] = useState<DeletionPending | null>(null);

  useEffect(() => {
    let active = true;
    getDeletionStatus()
      .then((resumed) => {
        if (active && resumed) setChallenge(resumed);
      })
      .catch(() => {
        /* best-effort resume; ignore */
      });
    return () => {
      active = false;
    };
  }, []);

  if (pending) {
    return <DeletionScheduledNotice pending={pending} />;
  }

  return (
    <>
      <SettingsCard data-testid="settings-card-danger-zone">
        <SettingsHeader title={t("title")} description={t("description")} />
        <div className="px-5 pb-5 pt-1 md:px-8 md:pb-6">
          <Button
            data-testid="open-delete-account"
            onClick={() => setPhraseOpen(true)}
            type="button"
            variant="danger"
          >
            {t("openButton")}
          </Button>
        </div>
      </SettingsCard>

      {phraseOpen ? (
        <ConfirmPhraseDialog
          onChallenge={(next) => {
            setPhraseOpen(false);
            setChallenge(next);
          }}
          onClose={() => setPhraseOpen(false)}
        />
      ) : null}

      {challenge ? (
        <DeletionCodeScreen
          challenge={challenge}
          onClose={() => setChallenge(null)}
          onPending={(scheduled) => {
            teardownAfterDeletion();
            setChallenge(null);
            setPending(scheduled);
          }}
          onRestart={() => setChallenge(null)}
        />
      ) : null}
    </>
  );
}
