"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { GbmChannelCard } from "@/components/import/gbm-channel-card";
import { ImportJobCard } from "@/components/import/import-job-card";
import { useGbmImport } from "@/features/import/hooks/use-gbm-import";

type Props = {
  /** Called once per job that completes with at least one accepted transaction. */
  onImported?: () => void;
  /** ADR-0052 FDR-14: portfolio the imported rows land in; omitted = the default. */
  portfolioId?: string;
};

export function GbmUploadSection({ onImported, portfolioId }: Props) {
  const t = useTranslations("import");
  const {
    jobs,
    uploading,
    uploadError,
    retryErrors,
    loadingRecent,
    stalled,
    uploadStatement,
    uploadConfirmations,
    retry,
    refresh,
    loadRecent,
  } = useGbmImport({ portfolioId });

  // Load the recent-uploads history once on mount.
  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  // Fire onImported exactly once per newly-completed job that imported rows.
  const notifiedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!onImported) return;
    for (const job of jobs) {
      if (job.status === "COMPLETED" && (job.result?.accepted ?? 0) > 0 && !notifiedRef.current.has(job.jobId)) {
        notifiedRef.current.add(job.jobId);
        onImported();
      }
    }
  }, [jobs, onImported]);

  return (
    <div className="space-y-5" data-testid="gbm-upload-section">
      <div className="grid gap-3 md:grid-cols-2">
        <GbmChannelCard
          accent="mxn"
          currency="MXN"
          custodian={t("statement.custodian")}
          title={t("statement.title")}
          description={t("statement.description")}
          useCases={["Smart Cash", "Trading México", "BMV", "SIC"]}
          loadRule={t("statement.loadRule")}
          multiple={false}
          dropHint={t("statement.dropHint")}
          uploading={uploading.statement}
          error={uploadError.statement}
          onFiles={(files) => void uploadStatement(files[0])}
          testid="gbm-channel-statement"
          // Canal deshabilitado a propósito: se mantiene visible pero inerte
          // (no elimina la sección). Reactivar quitando `disabled`.
          disabled
        />

        <GbmChannelCard
          accent="usd"
          currency="USD"
          custodian={t("drivewealth.custodian")}
          title={t("drivewealth.title")}
          description={t("drivewealth.description")}
          useCases={["Trading Global", "Trading USA", t("drivewealth.fractions")]}
          loadRule={t("drivewealth.loadRule")}
          multiple
          dropHint={t("drivewealth.dropHint")}
          uploading={uploading.confirmations}
          error={uploadError.confirmations}
          onFiles={(files) => void uploadConfirmations(files)}
          testid="gbm-channel-drivewealth"
        />
      </div>

      {stalled ? (
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-300"
          data-testid="import-poll-stalled"
        >
          <span>{t("stalled")}</span>
          <Button data-testid="import-refresh" onClick={refresh} type="button" variant="outline">
            {t("refresh")}
          </Button>
        </div>
      ) : null}

      {jobs.length > 0 ? (
        <div className="space-y-3" data-testid="import-jobs-list">
          <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">{t("recent")}</h4>
          {jobs.map((job) => (
            <ImportJobCard
              job={job}
              key={job.jobId}
              onRetry={retry}
              onReviewChanged={onImported}
              retryError={retryErrors[job.jobId]}
            />
          ))}
        </div>
      ) : loadingRecent ? (
        <p className="text-sm text-neutral-500" data-testid="import-jobs-loading">
          {t("loadingHistory")}
        </p>
      ) : (
        <p className="text-sm text-neutral-500" data-testid="import-jobs-empty">
          {t("empty")}
        </p>
      )}
    </div>
  );
}
