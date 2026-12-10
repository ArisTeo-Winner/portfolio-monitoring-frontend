import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { AssetChartRange, AssetMarker } from "@/features/portfolio/types/asset-chart.types";
import { scopedPath } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

export async function getAssetMarkers(symbol: string, range: AssetChartRange, scope?: PortfolioScope): Promise<AssetMarker[]> {
  const path = scopedPath(`${endpoints.portfolio.assetMarkers(symbol)}?range=${range}`, scope);
  return apiRequest<AssetMarker[]>(path, { auth: true });
}
