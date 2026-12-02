"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { PortfolioSummaryResponse } from "@/features/portfolio/types/portfolio-summary.types";

export function getPortfolioSummary() {
  return apiRequest<PortfolioSummaryResponse>(endpoints.portfolio.summary, { auth: true });
}

// ADR-0044 F2: the summary now comes back in the user's base currency and its
// TWR/MWR figures differ between USD and MXN, so the base currency is part of the
// cache identity. Keying by it keeps a stale prior-currency summary from being
// served after a base-currency switch. Pass the value from
// `resolveDisplayCurrency(entries[0]?.presentation)`; omit it for the legacy key.
export function usePortfolioSummary(currency?: string) {
  return useQuery({
    queryKey: ["portfolio-summary", currency ?? "base"],
    queryFn: getPortfolioSummary,
  });
}
