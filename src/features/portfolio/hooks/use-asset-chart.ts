"use client";

import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import { useDataScope } from "@/features/portfolios/context/data-scope";
import { scopedPath } from "@/features/portfolios/model/portfolio.rules";
import type {
  AssetHistoryPoint,
  AssetHistoryV2Response,
  AssetMarkerPoint,
  ChartRange,
} from "@/types/portfolio-chart";

// ADR-0044 F3: opt into the wrapped response so the series comes back in the
// user's presentation currency with a `meta.currency` to label the axis.
const PORTFOLIO_V2_ACCEPT = "application/vnd.portfolio.v2+json";

type AssetChartState = {
  history: AssetHistoryPoint[] | null;
  markers: AssetMarkerPoint[] | null;
  /** Currency of the series (meta.currency). null on the legacy array response. */
  currency: string | null;
  loading: boolean;
  error: string | null;
};

const INITIAL_STATE: AssetChartState = {
  history: null,
  markers: null,
  currency: null,
  loading: true,
  error: null,
};

/** The wrapped v2 response carries a `series`; the legacy one is a bare array. */
function isV2(
  res: AssetHistoryV2Response | AssetHistoryPoint[] | null,
): res is AssetHistoryV2Response {
  return !!res && !Array.isArray(res) && Array.isArray((res as AssetHistoryV2Response).series);
}

export function useAssetChart(symbol: string, range: ChartRange): AssetChartState {
  const [state, setState] = useState<AssetChartState>(INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);
  // ADR-0052 F3: the position's series and markers within the active portfolio.
  const dataScope = useDataScope();
  const { ready, scope, key: scopeKey } = dataScope;

  useEffect(() => {
    if (!symbol || !ready) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState({ history: null, markers: null, currency: null, loading: true, error: null });

    const opts = { auth: true, signal: controller.signal };

    // Ask for the wrapped v2 response; if the backend hasn't shipped it yet it
    // ignores the header and returns the legacy array, which we still handle.
    const historyReq = apiRequest<AssetHistoryV2Response | AssetHistoryPoint[]>(
      scopedPath(`${endpoints.portfolio.assetHistory(symbol)}?range=${range}`, scope),
      { ...opts, headers: { Accept: PORTFOLIO_V2_ACCEPT } },
    );
    // Markers are optional — a failure there must never block the chart. The
    // legacy /markers endpoint still returns ready-to-render marker points.
    const markersReq = apiRequest<AssetMarkerPoint[]>(
      scopedPath(`${endpoints.portfolio.assetMarkers(symbol)}?range=${range}`, scope),
      opts,
    ).catch((): AssetMarkerPoint[] => []);

    Promise.all([historyReq, markersReq])
      .then(([historyRes, markers]) => {
        if (controller.signal.aborted) return;
        const history = isV2(historyRes) ? [...historyRes.series] : historyRes;
        const currency = isV2(historyRes) ? historyRes.meta.currency : null;
        setState({ history, markers, currency, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Failed to load asset chart data";
        setState({ history: null, markers: null, currency: null, loading: false, error: message });
      });

    return () => {
      controller.abort();
    };
    // scopeKey stands in for `scope`, whose object identity changes per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, range, ready, scopeKey]);

  return state;
}
