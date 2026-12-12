"use client";

import { useTranslations } from "next-intl";
import { FileUp, FolderPlus, PencilLine } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * First-run state for a user with zero portfolios (CMC / Google Finance /
 * Snowball pattern): no portfolio is auto-created, so the page guides the user
 * to start one. The "add" and "import" cards create the first portfolio
 * implicitly on click (its name comes localized from `create.namePlaceholder`),
 * since the backend requires a portfolio before a transaction or an import
 * (PORTFOLIO_REQUIRED). "Create empty" opens the normal create dialog.
 */
export function PortfolioOnboarding({
  onAddFirst,
  onImportFirst,
  onCreateEmpty,
  busy = false,
}: {
  onAddFirst: () => void;
  onImportFirst: () => void;
  onCreateEmpty: () => void;
  busy?: boolean;
}) {
  const t = useTranslations("portfolioWorkspaces.onboarding");
  return (
    <section
      className="mx-auto w-full max-w-3xl px-4 py-10 max-sm:px-3 max-sm:py-6"
      data-testid="portfolio-onboarding"
    >
      <div className="mb-6 text-center max-sm:mb-5">
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-white max-sm:text-xl">{t("title")}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#9aa6b6]">{t("subtitle")}</p>
      </div>
      <div className="flex flex-col gap-3">
        <OnboardingCard
          body={t("addBody")}
          busy={busy}
          icon={<PencilLine className="h-5 w-5" />}
          onSelect={onAddFirst}
          primary
          testId="portfolio-onboarding-add"
          title={t("addTitle")}
        />
        <OnboardingCard
          body={t("importBody")}
          busy={busy}
          icon={<FileUp className="h-5 w-5" />}
          onSelect={onImportFirst}
          testId="portfolio-onboarding-import"
          title={t("importTitle")}
        />
        <OnboardingCard
          body={t("createBody")}
          busy={busy}
          icon={<FolderPlus className="h-5 w-5" />}
          onSelect={onCreateEmpty}
          testId="portfolio-onboarding-create"
          title={t("createTitle")}
        />
      </div>
    </section>
  );
}

function OnboardingCard({
  icon,
  title,
  body,
  onSelect,
  primary = false,
  busy = false,
  testId,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  onSelect: () => void;
  primary?: boolean;
  busy?: boolean;
  testId: string;
}) {
  return (
    <button
      className={cn(
        "flex items-start gap-4 rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-60",
        primary ? "border-[#17c784] bg-[#15181e] hover:bg-[#1b2028]" : "border-[#5b6575] hover:bg-[#1b2028]",
      )}
      data-testid={testId}
      disabled={busy}
      onClick={onSelect}
      type="button"
    >
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-full",
          primary ? "bg-[#17c784] text-[#04140d]" : "bg-[#15181e] text-[#9aa6b6]",
        )}
      >
        {icon}
      </span>
      <span className="flex flex-col gap-1">
        <span className="font-semibold text-white">{title}</span>
        <span className="text-sm text-[#9aa6b6]">{body}</span>
      </span>
    </button>
  );
}
