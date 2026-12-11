"use client";

import { useTranslations } from "next-intl";
import { PieChart, Plus, Upload } from "lucide-react";
import { Link } from "@/i18n/navigation";

/**
 * First-run guided empty state for the dashboard (shown when the user has no
 * assets yet). Replaces the wall of $0.00 stat cards with a single welcoming
 * screen that offers the two intended onboarding paths: record the first
 * transaction manually, or import a CSV/broker statement. The import route
 * ({@code /settings/connections}) hosts the GBM import panel.
 */
export function DashboardOnboardingState({ onAddTransaction }: { onAddTransaction: () => void }) {
  const t = useTranslations("dashboard.empty");

  return (
    <section
      className="flex flex-col items-center rounded-[1.4rem] bg-[#111317] px-6 py-14 text-center shadow-[0_30px_84px_rgba(0,0,0,0.32)]"
      data-testid="dashboard-empty-state"
    >
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0f2f24] text-[#17c784]">
        <PieChart aria-hidden="true" className="h-8 w-8" />
      </span>
      <p className="mt-6 text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[#17c784]">{t("eyebrow")}</p>
      <h2 className="mt-3 text-[1.6rem] font-semibold tracking-[-0.04em] text-white">{t("title")}</h2>
      <p className="mt-3 max-w-[34rem] text-[0.95rem] leading-7 text-[#7f8aa3]">{t("body")}</p>
      <div className="mt-8 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
        <button
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[0.9rem] bg-[#17c784] px-6 text-[0.95rem] font-semibold text-[#06281d] transition hover:bg-[#15b579] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5b7cff] sm:w-auto"
          data-testid="dashboard-empty-add"
          onClick={onAddTransaction}
          type="button"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          {t("addCta")}
        </button>
        <Link
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[0.9rem] bg-[#151920] px-6 text-[0.95rem] font-semibold text-white transition hover:bg-[#1a1f29] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5b7cff] sm:w-auto"
          data-testid="dashboard-empty-import"
          href="/settings/connections"
        >
          <Upload aria-hidden="true" className="h-4 w-4" />
          {t("importCta")}
        </Link>
      </div>
    </section>
  );
}
