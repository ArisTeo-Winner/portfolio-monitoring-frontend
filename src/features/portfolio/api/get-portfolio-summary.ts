"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { PortfolioSummaryResponse } from "@/features/portfolio/types/portfolio-summary.types";
import { useDataScope } from "@/features/portfolios/context/data-scope";
import { scopedPath } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

export function getPortfolioSummary(scope?: PortfolioScope) {
  return apiRequest<PortfolioSummaryResponse>(scopedPath(endpoints.portfolio.summary, scope), { auth: true });
}

// ADR-0044 F2: the summary now comes back in the user's base currency and its
// TWR/MWR figures differ between USD and MXN, so the base currency is part of the
// cache identity. Keying by it keeps a stale prior-currency summary from being
// served after a base-currency switch. Pass the value from
// `resolveDisplayCurrency(entries[0]?.presentation)`; omit it for the legacy key.
// ADR-0052 F3: scoped to the active portfolio when the page has one.
export function usePortfolioSummary(currency?: string) {
  const data = useDataScope();
  return useQuery({
    queryKey: ["portfolio-summary", currency ?? "base", data.key],
    queryFn: () => getPortfolioSummary(data.scope),
    enabled: data.ready,
  });
}
