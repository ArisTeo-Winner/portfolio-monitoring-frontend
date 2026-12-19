"use client";

import { useQuery } from "@tanstack/react-query";
import { getPortfolioHistory } from "@/features/portfolio/api/get-portfolio-history";
import { useDataScope } from "@/features/portfolios/context/data-scope";

/**
 * Fetches portfolio holdings history.
 * - assetType: when provided, returns history filtered to that asset type only.
 *   Pass undefined (or "overview") to get the consolidated total portfolio history.
 * - currency: the presentation/base currency the series is denominated in (ADR-0044
 *   F2). It belongs in the queryKey because the backend now returns the series in the
 *   user's base currency and TWR/MWR are no longer currency-invariant — keying by it
 *   stops the chart serving the previous currency's cached data for up to `staleTime`
 *   after a base-currency switch. Pass the value from
 *   `resolveDisplayCurrency(entries[0]?.presentation)`; omit it to keep the legacy key.
 * - ADR-0052 F3: scoped to the active portfolio when the page has one.
 */
export function usePortfolioHistory(range: string, assetType?: string, currency?: string) {
  const normalizedAssetType = assetType && assetType !== "overview" ? assetType : undefined;
  const data = useDataScope();

  return useQuery({
    queryKey: ["portfolio-history", range, normalizedAssetType ?? "total", currency ?? "base", data.key],
    queryFn: () => getPortfolioHistory(range, normalizedAssetType, data.scope),
    enabled: data.ready,
    staleTime: 30_000,
  });
}
