import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { AssetChartRange, HistoryPoint } from "@/features/portfolio/types/asset-chart.types";
import { scopedPath } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

export async function getAssetHistory(symbol: string, range: AssetChartRange, scope?: PortfolioScope): Promise<HistoryPoint[]> {
  const path = scopedPath(`${endpoints.portfolio.assetHistory(symbol)}?range=${range}`, scope);
  return apiRequest<HistoryPoint[]>(path, { auth: true });
}
