"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { useErrorMessages } from "@/core/i18n/use-error-messages";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { SettingsSelect } from "@/components/settings/settings-controls";
import { SettingsActions, SettingsCard, SettingsField, SettingsHeader } from "@/components/settings/settings-layout";
import { getAccountSettings, updateAccountSettings } from "@/features/settings/api/settings";

type AccountMessages = {
  max: (count: number) => string;
  dateInvalid: string;
  timezoneRequired: string;
};

function buildAccountSchema(m: AccountMessages) {
  return z.object({
    firstName: z.string().max(60, m.max(60)).optional(),
    lastName: z.string().max(60, m.max(60)).optional(),
    phoneNumber: z.string().max(30, m.max(30)).optional(),
    address: z.string().max(120, m.max(120)).optional(),
    city: z.string().max(80, m.max(80)).optional(),
    state: z.string().max(80, m.max(80)).optional(),
    postalCode: z.string().max(20, m.max(20)).optional(),
    country: z.string().max(80, m.max(80)).optional(),
    dateOfBirth: z.date({ error: m.dateInvalid }).nullable().optional(),
    preferredCurrency: z.enum(["USD", "EUR", "MXN"]),
    timezone: z.string().min(1, m.timezoneRequired),
  });
}

type AccountFormValues = z.infer<ReturnType<typeof buildAccountSchema>>;

const fallbackTimezones = ["America/Mexico_City", "America/New_York", "America/Los_Angeles", "UTC"];

export function AccountSettingsForm() {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const tValidation = useTranslations("validation");
  const errorMessages = useErrorMessages();
  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);
  const accountSchema = useMemo(
    () =>
      buildAccountSchema({
        max: (count) => tValidation("maxChars", { count: String(count) }),
        dateInvalid: t("account.dateInvalid"),
        timezoneRequired: t("account.timezoneRequired"),
      }),
    [t, tValidation],
  );
  const currencyOptions = [
    { label: t("account.currencies.USD"), value: "USD" },
    // EUR is not supported by the presentation-currency layer yet (no USD/EUR FX
    // pair in v1 — the backend falls back to USD). Disabled until it lands.
    { label: t("account.currencies.EUR"), value: "EUR", disabled: true },
    { label: t("account.currencies.MXN"), value: "MXN" },
  ];

  const {
    formState: { errors, isDirty, isSubmitting },
    handleSubmit,
    register,
    reset,
  } = useForm<AccountFormValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phoneNumber: "",
      address: "",
      city: "",
      state: "",
      postalCode: "",
      country: "",
      dateOfBirth: null,
      preferredCurrency: "USD",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    },
  });

  useEffect(() => {
    let active = true;

    getAccountSettings()
      .then((account) => {
        if (!active) return;
        reset({
          firstName: account.firstName ?? "",
          lastName: account.lastName ?? "",
          phoneNumber: account.phoneNumber ?? "",
          address: account.address ?? "",
          city: account.city ?? "",
          state: account.state ?? "",
          postalCode: account.postalCode ?? "",
          country: account.country ?? "",
          dateOfBirth: account.dateOfBirth ? new Date(account.dateOfBirth) : null,
          preferredCurrency: normalizeCurrency(account.preferredCurrency),
          timezone: account.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        });
      })
      .catch((requestError) =>
        setError(errorMessages.api(requestError, t("account.loadFailed"))),
      )
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reset, errorMessages, t]);

  async function onSubmit(values: AccountFormValues) {
    setError(null);
    setSaved(false);

    const payload = {
      ...values,
      dateOfBirth: values.dateOfBirth ? toISODate(values.dateOfBirth) : null,
    };

    try {
      const updated = await updateAccountSettings(payload);
      reset({
        firstName: updated.firstName ?? values.firstName,
        lastName: updated.lastName ?? values.lastName,
        phoneNumber: updated.phoneNumber ?? values.phoneNumber,
        address: updated.address ?? values.address,
        city: updated.city ?? values.city,
        state: updated.state ?? values.state,
        postalCode: updated.postalCode ?? values.postalCode,
        country: updated.country ?? values.country,
        dateOfBirth: updated.dateOfBirth ? new Date(updated.dateOfBirth) : (values.dateOfBirth ?? null),
        preferredCurrency: normalizeCurrency(updated.preferredCurrency ?? values.preferredCurrency),
        timezone: updated.timezone ?? values.timezone,
      });
      setSaved(true);
    } catch (requestError) {
      setError(errorMessages.api(requestError, t("account.saveFailed")));
    }
  }

  const inputClass = "bg-neutral-950";

  return (
    <div className="space-y-4">
      <SettingsCard data-testid="settings-card-account">
        <SettingsHeader
          title={t("account.title")}
          description={t("account.description")}
        />

        {(error || saved) ? (
          <div className="px-5 pt-4 md:px-8">
            {error ? <ProblemAlert message={error} /> : null}
            {saved ? (
              <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
                {t("account.saved")}
              </p>
            ) : null}
          </div>
        ) : null}

        <form data-testid="account-settings-form" onSubmit={handleSubmit(onSubmit)}>
          <div className="divide-y divide-neutral-800">

            <SettingsField label={t("account.name")}>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  data-testid="first-name-input"
                  disabled={loading}
                  error={errors.firstName?.message}
                  hideLabel
                  label={t("account.firstName")}
                  placeholder={t("account.placeholders.firstName")}
                  wrapperClassName={inputClass}
                  {...register("firstName")}
                />
                <Input
                  data-testid="last-name-input"
                  disabled={loading}
                  error={errors.lastName?.message}
                  hideLabel
                  label={t("account.lastName")}
                  placeholder={t("account.placeholders.lastName")}
                  wrapperClassName={inputClass}
                  {...register("lastName")}
                />
              </div>
            </SettingsField>

            <SettingsField label={t("account.phone")}>
              <Input
                data-testid="phone-input"
                disabled={loading}
                error={errors.phoneNumber?.message}
                hideLabel
                label={t("account.phone")}
                placeholder="+52 55 1234 5678"
                type="tel"
                wrapperClassName={inputClass}
                {...register("phoneNumber")}
              />
            </SettingsField>

            <SettingsField label={t("account.address")}>
              <Input
                data-testid="address-input"
                disabled={loading}
                error={errors.address?.message}
                hideLabel
                label={t("account.address")}
                placeholder={t("account.placeholders.address")}
                wrapperClassName={inputClass}
                {...register("address")}
              />
            </SettingsField>

            <SettingsField label={t("account.cityState")}>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  data-testid="city-input"
                  disabled={loading}
                  error={errors.city?.message}
                  hideLabel
                  label={t("account.city")}
                  placeholder={t("account.placeholders.city")}
                  wrapperClassName={inputClass}
                  {...register("city")}
                />
                <Input
                  data-testid="state-input"
                  disabled={loading}
                  error={errors.state?.message}
                  hideLabel
                  label={t("account.state")}
                  placeholder={t("account.placeholders.state")}
                  wrapperClassName={inputClass}
                  {...register("state")}
                />
              </div>
            </SettingsField>

            <SettingsField label={t("account.postalCountry")}>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  data-testid="postal-code-input"
                  disabled={loading}
                  error={errors.postalCode?.message}
                  hideLabel
                  label={t("account.postalCode")}
                  placeholder={t("account.placeholders.postalCode")}
                  wrapperClassName={inputClass}
                  {...register("postalCode")}
                />
                <Input
                  data-testid="country-input"
                  disabled={loading}
                  error={errors.country?.message}
                  hideLabel
                  label={t("account.country")}
                  placeholder={t("account.placeholders.country")}
                  wrapperClassName={inputClass}
                  {...register("country")}
                />
              </div>
            </SettingsField>

            <SettingsField label={t("account.dateOfBirth")}>
              <Input
                data-testid="date-of-birth-input"
                disabled={loading}
                error={errors.dateOfBirth?.message}
                hideLabel
                inputClassName="[color-scheme:dark]"
                label={t("account.dateOfBirth")}
                max={new Date().toISOString().split("T")[0]}
                type="date"
                wrapperClassName={inputClass}
                {...register("dateOfBirth", { valueAsDate: true })}
              />
            </SettingsField>

            <SettingsField label={t("account.currency")}>
              <SettingsSelect
                data-testid="base-currency-select"
                disabled={loading}
                error={errors.preferredCurrency?.message}
                hideLabel
                label={t("account.currency")}
                options={currencyOptions}
                {...register("preferredCurrency")}
              />
            </SettingsField>

            <SettingsField label={t("account.timezone")}>
              <SettingsSelect
                data-testid="timezone-select"
                disabled={loading}
                error={errors.timezone?.message}
                hideLabel
                label={t("account.timezone")}
                options={timezoneOptions}
                {...register("timezone")}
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
              {tCommon("cancel")}
            </Button>
            <Button
              className="h-12 rounded-2xl font-semibold"
              data-testid="settings-save-button"
              disabled={loading || isSubmitting || !isDirty}
              type="submit"
            >
              {isSubmitting ? t("saving") : t("account.save")}
            </Button>
          </SettingsActions>
        </form>
      </SettingsCard>
    </div>
  );
}

function toISODate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeCurrency(value?: string) {
  return value === "EUR" || value === "MXN" || value === "USD" ? value : "USD";
}

function getTimezoneOptions() {
  const timezones =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : fallbackTimezones;
  return timezones.map((timezone) => ({ label: timezone, value: timezone }));
}
