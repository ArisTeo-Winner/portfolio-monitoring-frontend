import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { PortfolioEntry } from "@/features/portfolio/types/portfolio.types";
import { scopedPath } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

/** A 404 means the scope holds no position in `symbol` (PORTFOLIO_ENTRY_NOT_FOUND). */
export function getPortfolioEntry(symbol: string, scope?: PortfolioScope) {
  return apiRequest<PortfolioEntry>(scopedPath(endpoints.portfolio.bySymbol(symbol), scope), {
    auth: true,
    method: "GET",
  });
}
