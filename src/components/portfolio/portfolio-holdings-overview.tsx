"use client";

import { HoldingsChart } from "@/components/portfolio/holdings-chart";
import type { PortfolioEntry } from "@/features/portfolio/types/portfolio.types";

export function PortfolioHoldingsOverview({
  collapsibleOnMobile = false,
  compact = false,
  portfolioId,
  entries,
  baseCurrency,
}: {
  collapsibleOnMobile?: boolean;
  /** Dashboard-only: hide figures duplicated by the summary row above. See HoldingsChart. */
  compact?: boolean;
  portfolioId: string;
  entries: PortfolioEntry[];
  /** Active display currency, used when the portfolio is empty (no envelope). */
  baseCurrency?: string;
}) {
  return <HoldingsChart baseCurrency={baseCurrency} collapsibleOnMobile={collapsibleOnMobile} compact={compact} entries={entries} portfolioId={portfolioId} />;
}
