"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getAssetHistory } from "@/features/portfolio/api/get-asset-history";
import { getAssetMarkers } from "@/features/portfolio/api/get-asset-markers";
import type { AssetChartRange, AssetMarker, HistoryPoint } from "@/features/portfolio/types/asset-chart.types";
import { useDataScope } from "@/features/portfolios/context/data-scope";

/** The position's value series and its BUY/SELL markers, in the active portfolio (ADR-0052 F3). */
export function useAssetChartData(symbol: string, range: AssetChartRange) {
  const scope = useDataScope();
  const historyQuery = useQuery({
    queryKey: ["asset-chart-history", symbol, range, scope.key],
    queryFn: () => getAssetHistory(symbol, range, scope.scope),
    enabled: Boolean(symbol) && scope.ready,
  });

  const markersQuery = useQuery({
    queryKey: ["asset-chart-markers", symbol, range, scope.key],
    queryFn: () => getAssetMarkers(symbol, range, scope.scope),
    enabled: Boolean(symbol) && scope.ready,
  });

  const data = useMemo<HistoryPoint[]>(
    () => historyQuery.data ?? [],
    [historyQuery.data],
  );

  const markers = useMemo<AssetMarker[]>(
    () => markersQuery.data ?? [],
    [markersQuery.data],
  );

  return {
    data,
    markers,
    isLoading: historyQuery.isLoading || markersQuery.isLoading,
    isError: historyQuery.isError || markersQuery.isError,
  };
}
