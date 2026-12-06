"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { useErrorMessages } from "@/core/i18n/use-error-messages";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { SettingsSelect, SettingsToggle } from "@/components/settings/settings-controls";
import { SettingsActions, SettingsCard, SettingsField, SettingsHeader } from "@/components/settings/settings-layout";
import { getPreferences, updatePreferences } from "@/features/settings/api/settings";
import type { PreferencesSettings } from "@/features/settings/types/settings.types";

// An unknown value (e.g. one the backend added later) means no option is
// selected, so the field asks the user to pick one.
function buildPreferencesSchema(required: string) {
  return z.object({
    autoSyncEnabled: z.boolean(),
    autoSyncFrequency: z.enum(["MANUAL", "15M", "1H", "6H", "24H"], { error: required }),
    chartDefaultTimeframe: z.enum(["24H", "7D", "30D", "90D", "1Y", "ALL"], { error: required }),
    dataProviderPriority: z.enum(["FIRST_AVAILABLE", "COINGECKO", "MANUAL"], { error: required }),
    pnlMethod: z.enum(["FIFO", "AVERAGE_COST"], { error: required }),
  });
}

const defaultValues: PreferencesSettings = {
  autoSyncEnabled: true,
  autoSyncFrequency: "1H",
  chartDefaultTimeframe: "30D",
  dataProviderPriority: "FIRST_AVAILABLE",
  pnlMethod: "FIFO",
};

export function PreferencesSettingsForm() {
  const t = useTranslations("settings");
  const tValidation = useTranslations("validation");
  const preferencesSchema = useMemo(() => buildPreferencesSchema(tValidation("required")), [tValidation]);
  const errorMessages = useErrorMessages();
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    control,
    formState: { errors, isDirty, isSubmitting },
    handleSubmit,
    register,
    reset,
  } = useForm<PreferencesSettings>({
    resolver: zodResolver(preferencesSchema),
    defaultValues,
  });

  useEffect(() => {
    let active = true;

    getPreferences()
      .then((preferences) => {
        if (active) reset(preferences);
      })
      .catch((requestError) =>
        setError(errorMessages.api(requestError, t("preferences.loadFailed"))),
      )
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reset, errorMessages, t]);

  async function onSubmit(values: PreferencesSettings) {
    setError(null);
    setSaved(false);

    try {
      const updated = await updatePreferences(values);
      reset({ ...values, ...updated });
      setSaved(true);
    } catch (requestError) {
      setError(errorMessages.api(requestError, t("preferences.saveFailed")));
    }
  }

  return (
    <div className="space-y-4">
      <SettingsCard data-testid="settings-card-preferences">
        <SettingsHeader
          title={t("preferences.title")}
          description={t("preferences.description")}
          icon={<SlidersHorizontal className="text-blue-400" size={20} />}
        />

        {(error || saved) ? (
          <div className="px-5 pt-4 md:px-8">
            {error ? <ProblemAlert message={error} /> : null}
            {saved ? (
              <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
                {t("preferences.saved")}
              </p>
            ) : null}
          </div>
        ) : null}

        <form data-testid="preferences-settings-form" onSubmit={handleSubmit(onSubmit)}>
          <div className="divide-y divide-neutral-800">
            <SettingsField label={t("preferences.pnlMethod")}>
              <SettingsSelect
                data-testid="pnl-method-select"
                disabled={loading}
                error={errors.pnlMethod?.message}
                hideLabel
                label={t("preferences.pnlMethod")}
                options={[
                  { label: "FIFO", value: "FIFO" },
                  { label: t("preferences.averageCost"), value: "AVERAGE_COST" },
                ]}
                {...register("pnlMethod")}
              />
            </SettingsField>
            <SettingsField label={t("preferences.chartRange")}>
              <SettingsSelect
                data-testid="chart-timeframe-select"
                disabled={loading}
                error={errors.chartDefaultTimeframe?.message}
                hideLabel
                label={t("preferences.chartRange")}
                options={[
                  { label: "24H", value: "24H" },
                  { label: "7D", value: "7D" },
                  { label: "30D", value: "30D" },
                  { label: "90D", value: "90D" },
                  { label: "1Y", value: "1Y" },
                  { label: t("preferences.all"), value: "ALL" },
                ]}
                {...register("chartDefaultTimeframe")}
              />
            </SettingsField>
            <SettingsField label={t("preferences.provider")}>
              <SettingsSelect
                data-testid="data-provider-select"
                disabled={loading}
                error={errors.dataProviderPriority?.message}
                hideLabel
                label={t("preferences.provider")}
                options={[
                  { label: t("preferences.firstAvailable"), value: "FIRST_AVAILABLE" },
                  { label: "CoinGecko", value: "COINGECKO" },
                  { label: t("preferences.manual"), value: "MANUAL" },
                ]}
                {...register("dataProviderPriority")}
              />
            </SettingsField>
            <SettingsField label={t("preferences.syncFrequency")}>
              <SettingsSelect
                data-testid="sync-frequency-select"
                disabled={loading}
                error={errors.autoSyncFrequency?.message}
                hideLabel
                label={t("preferences.syncFrequency")}
                options={[
                  { label: t("preferences.manual"), value: "MANUAL" },
                  { label: t("preferences.frequency.m15"), value: "15M" },
                  { label: t("preferences.frequency.h1"), value: "1H" },
                  { label: t("preferences.frequency.h6"), value: "6H" },
                  { label: t("preferences.frequency.d1"), value: "24H" },
                ]}
                {...register("autoSyncFrequency")}
              />
            </SettingsField>
            <SettingsField label={t("preferences.autoSync")}>
              <Controller
                control={control}
                name="autoSyncEnabled"
                render={({ field }) => (
                  <SettingsToggle
                    checked={field.value}
                    data-testid="auto-sync-toggle"
                    description={t("preferences.autoSyncDescription")}
                    disabled={loading}
                    label={t("preferences.autoSyncLabel")}
                    onChange={(event) => field.onChange(event.target.checked)}
                  />
                )}
              />
            </SettingsField>
          </div>

          <SettingsActions>
            <Button
              className="h-12 rounded-2xl font-semibold"
              data-testid="settings-reset-button"
              disabled={loading || isSubmitting || !isDirty}
              onClick={() => reset()}
              type="button"
              variant="secondary"
            >
              {t("preferences.reset")}
            </Button>
            <Button
              className="h-12 rounded-2xl font-semibold"
              data-testid="settings-save-button"
              disabled={loading || isSubmitting || !isDirty}
              type="submit"
            >
              {isSubmitting ? t("saving") : t("preferences.save")}
            </Button>
          </SettingsActions>
        </form>
      </SettingsCard>
    </div>
  );
}
