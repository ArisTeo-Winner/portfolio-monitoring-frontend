import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { PortfolioHistoryResponse } from "@/features/portfolio/types/portfolio-history.types";
import { scopedPath } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

export async function getPortfolioHistory(
  range: string,
  assetType?: string,
  scope?: PortfolioScope,
): Promise<PortfolioHistoryResponse> {
  const params = new URLSearchParams({ range });
  if (assetType) params.set("assetTypes", assetType);

  return apiRequest<PortfolioHistoryResponse>(
    scopedPath(`${endpoints.portfolio.history}?${params.toString()}`, scope),
    { auth: true },
  );
}
