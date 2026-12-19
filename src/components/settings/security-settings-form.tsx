"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useErrorMessages } from "@/core/i18n/use-error-messages";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { SettingsActions, SettingsCard, SettingsField, SettingsHeader } from "@/components/settings/settings-layout";
import { changePassword, getAccountSettings } from "@/features/settings/api/settings";
import type { AccountSettings } from "@/features/settings/types/settings.types";

type PasswordMessages = {
  confirmRequired: string;
  currentRequired: string;
  min8: string;
  needsUppercase: string;
  needsLowercase: string;
  needsNumber: string;
  needsSymbol: string;
  mismatch: string;
};

function buildPasswordSchema(m: PasswordMessages) {
  return z
    .object({
      confirmPassword: z.string().min(1, m.confirmRequired),
      currentPassword: z.string().min(1, m.currentRequired),
      newPassword: z
        .string()
        .min(8, m.min8)
        .regex(/[A-Z]/, m.needsUppercase)
        .regex(/[a-z]/, m.needsLowercase)
        .regex(/[0-9]/, m.needsNumber)
        .regex(/[^A-Za-z0-9]/, m.needsSymbol),
    })
    .refine((values) => values.newPassword === values.confirmPassword, {
      message: m.mismatch,
      path: ["confirmPassword"],
    });
}

type PasswordFormValues = z.infer<ReturnType<typeof buildPasswordSchema>>;

export function SecuritySettingsForm() {
  const t = useTranslations("settings.security");
  const tSettings = useTranslations("settings");
  const tValidation = useTranslations("validation");
  const errorMessages = useErrorMessages();
  const format = useFormatter();
  const passwordSchema = useMemo(
    () =>
      buildPasswordSchema({
        confirmRequired: t("confirmRequired"),
        currentRequired: t("currentRequired"),
        min8: tValidation("minChars", { count: "8" }),
        needsUppercase: tValidation("needsUppercase"),
        needsLowercase: tValidation("needsLowercase"),
        needsNumber: tValidation("needsNumber"),
        needsSymbol: tValidation("needsSymbol"),
        mismatch: t("mismatch"),
      }),
    [t, tValidation],
  );
  const formatDate = (value?: string | null) =>
    value ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : null;
  const [account, setAccount] = useState<AccountSettings | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingValues, setPendingValues] = useState<PasswordFormValues | null>(null);

  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    reset,
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      confirmPassword: "",
      currentPassword: "",
      newPassword: "",
    },
  });

  useEffect(() => {
    getAccountSettings()
      .then(setAccount)
      .catch(() => setAccount(null));
  }, []);

  function requestConfirmation(values: PasswordFormValues) {
    setError(null);
    setPendingValues(values);
    setConfirmOpen(true);
  }

  async function submitConfirmedPasswordChange() {
    if (!pendingValues) return;

    try {
      await changePassword({
        currentPassword: pendingValues.currentPassword,
        newPassword: pendingValues.newPassword,
      });
      reset();
      setPendingValues(null);
      setConfirmOpen(false);
      setSuccessOpen(true);
    } catch (requestError) {
      setConfirmOpen(false);
      setError(errorMessages.api(requestError, t("changeFailed")));
    }
  }

  return (
    <div className="space-y-4" data-testid="security-settings-section">
      {/* Status: password last updated */}
      <SettingsCard data-testid="password-status-card">
        <SettingsHeader
          title={t("passwordTitle")}
          description={t("passwordDescription")}
        />
        <div className="divide-y divide-neutral-800">
          <StatusRow label={t("lastUpdated")} value={formatDate(account?.passwordLastUpdatedAt) ?? tSettings("notAvailable")}>
            <Badge tone={account?.passwordLastUpdatedAt ? "success" : "default"}>{t("tracked")}</Badge>
          </StatusRow>
        </div>
      </SettingsCard>

      {/* Status: 2FA */}
      <SettingsCard data-testid="twofa-status-card">
        <SettingsHeader
          title={t("twoFactorTitle")}
          description={t("twoFactorDescription")}
        />
        <div className="divide-y divide-neutral-800">
          {typeof account?.twoFactorEnabled === "boolean" ? (
            <StatusRow label={t("authenticator")} value={account.twoFactorEnabled ? t("enabled") : t("disabled")}>
              <Badge tone={account.twoFactorEnabled ? "success" : "danger"}>
                {account.twoFactorEnabled ? t("enabled") : t("disabled")}
              </Badge>
            </StatusRow>
          ) : (
            <StatusRow label={t("authenticator")} value={t("notReported")}>
              <Badge>{t("unavailable")}</Badge>
            </StatusRow>
          )}
        </div>
      </SettingsCard>

      {/* Form: change password */}
      <SettingsCard data-testid="settings-card-security">
        <SettingsHeader
          title={t("changeTitle")}
          description={t("changeDescription")}
          icon={<ShieldCheck className="text-blue-400" size={20} />}
        />

        {error ? (
          <div className="px-5 pt-4 md:px-8">
            <ProblemAlert message={error} />
          </div>
        ) : null}

        <form data-testid="security-settings-form" onSubmit={handleSubmit(requestConfirmation)}>
          <div className="divide-y divide-neutral-800">
            <SettingsField label={t("current")}>
              <Input
                autoComplete="current-password"
                data-testid="current-password-input"
                error={errors.currentPassword?.message}
                hideLabel
                icon={<LockKeyhole size={20} />}
                label={t("current")}
                type="password"
                wrapperClassName="bg-neutral-950"
                {...register("currentPassword")}
              />
            </SettingsField>
            <SettingsField label={t("new")}>
              <Input
                autoComplete="new-password"
                data-testid="new-password-input"
                error={errors.newPassword?.message}
                hideLabel
                icon={<LockKeyhole size={20} />}
                label={t("new")}
                type="password"
                wrapperClassName="bg-neutral-950"
                {...register("newPassword")}
              />
            </SettingsField>
            <SettingsField label={t("confirm")}>
              <Input
                autoComplete="new-password"
                data-testid="confirm-password-input"
                error={errors.confirmPassword?.message}
                hideLabel
                icon={<LockKeyhole size={20} />}
                label={t("confirm")}
                type="password"
                wrapperClassName="bg-neutral-950"
                {...register("confirmPassword")}
              />
            </SettingsField>
          </div>

          <SettingsActions>
            <Button
              className="h-12 rounded-2xl font-semibold"
              data-testid="settings-save-button"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? t("updating") : t("update")}
            </Button>
          </SettingsActions>
        </form>
      </SettingsCard>

      <ConfirmDialog
        body={t("confirmBody")}
        confirmLabel={t("confirmLabel")}
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={submitConfirmedPasswordChange}
        pending={isSubmitting}
        title={t("confirmTitle")}
      />

      <ConfirmDialog
        body={t("successBody")}
        confirmLabel={t("done")}
        isOpen={successOpen}
        onClose={() => setSuccessOpen(false)}
        onConfirm={() => setSuccessOpen(false)}
        title={t("successTitle")}
      />
    </div>
  );
}

function StatusRow({ children, label, value }: { children: ReactNode; label: string; value: string }) {
  return (
    <div
      data-testid="settings-field"
      className="grid gap-2 px-5 py-4 md:gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto] md:items-center md:px-8 md:py-5"
    >
      <p className="text-sm font-semibold text-zinc-400">{label}</p>
      <p className="text-sm font-semibold text-neutral-100 tabular-nums md:text-base">{value}</p>
      {children}
    </div>
  );
}


