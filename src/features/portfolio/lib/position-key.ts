import type { PortfolioEntry } from "@/features/portfolio/types/portfolio.types";

/**
 * Stable id for a position row. In Overview the backend aggregates a position
 * across portfolios and sends `portfolioEntryId: null` (ADR-0052 FDR-04), so the
 * instrument itself identifies the row.
 */
export function positionKey(entry: Pick<PortfolioEntry, "portfolioEntryId" | "assetSymbol" | "assetType">) {
  return entry.portfolioEntryId ?? `${entry.assetType}:${entry.assetSymbol}`;
}
