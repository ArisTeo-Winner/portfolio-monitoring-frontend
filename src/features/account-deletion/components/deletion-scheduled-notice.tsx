"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { DeletionPending } from "@/features/account-deletion/types";

/**
 * ADR-0060 D6. Shown once the account is scheduled for deletion (after the code
 * or the email link). `scheduledFor` arrives in UTC and is rendered in the
 * viewer's local timezone. Self-contained: it depends on no session, so it keeps
 * working after the teardown.
 */
export function DeletionScheduledNotice({ pending }: { pending: DeletionPending }) {
  const t = useTranslations("settings.dangerZone.scheduled");
  const locale = useLocale();
  const when = formatLocal(pending.scheduledFor, locale);

  return (
    <div
      className="space-y-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 text-center"
      data-testid="deletion-scheduled-notice"
      role="status"
    >
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
        <ClockIcon />
      </span>
      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-neutral-50">{t("title")}</h2>
        <p className="text-sm leading-relaxed text-neutral-400">{t("body", { date: when })}</p>
      </div>
      <Link
        className="inline-flex h-11 items-center justify-center rounded-xl bg-neutral-800 px-6 text-sm font-semibold text-neutral-100 transition hover:bg-neutral-700"
        href="/login"
      >
        {t("goToLogin")}
      </Link>
    </div>
  );
}

function formatLocal(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date);
}

function ClockIcon() {
  return (
    <svg aria-hidden="true" className="h-6 w-6" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.6" />
      <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}
