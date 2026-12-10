"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { ReceivedDividend } from "@/features/portfolio/types/received-dividend.types";
import { useDataScope } from "@/features/portfolios/context/data-scope";
import { scopedPath } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

export function getReceivedDividends(scope?: PortfolioScope) {
  return apiRequest<ReceivedDividend[]>(scopedPath(endpoints.dividends.mine, scope), { auth: true });
}

// "Mis Dividendos" — received dividends with the user's own amounts. The backend
// caches this ~5 min (private, max-age=300), so mirror that client-side and never
// refetch on focus. Additive endpoint: on a backend that predates ADR-0029 the
// query simply errors and the consuming section self-hides.
// ADR-0052 F3: scoped to the active portfolio when the page has one.
export function useReceivedDividends() {
  const scope = useDataScope();
  return useQuery({
    queryKey: ["received-dividends", scope.key],
    queryFn: () => getReceivedDividends(scope.scope),
    enabled: scope.ready,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}
