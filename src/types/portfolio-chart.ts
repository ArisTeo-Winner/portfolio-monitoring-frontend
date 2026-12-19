// Strict TypeScript contracts aligned with backend historical engine contract.
// DO NOT extend with frontend-inferred fields.

// Tokens canónicos de rango de historial (alineados con el backend). Los viejos
// (24h/7d/30d/90d/180d/1y/all) siguen aceptándose como alias en el backend, pero el
// frontend ya solo emite estos.
export type ChartRange = "1D" | "1S" | "1M" | "3M" | "6M" | "1Y" | "ALL";

export type ChartResolution = "1m" | "5m" | "15m" | "1h" | "4h" | "8h" | "1d" | "1w";

export type TimeValuePoint = {
  readonly time: number;
  readonly value: number;
};

export type PortfolioTotalHistoryResponse = {
  readonly seriesType: "portfolio_total";
  readonly currency: "USD";
  readonly range: ChartRange;
  readonly resolution: ChartResolution;
  readonly from: number;
  readonly to: number;
  readonly points: readonly TimeValuePoint[];
};

// Backend returns plain arrays for asset-level endpoints
export type AssetHistoryPoint = {
  readonly time: number;
  readonly value: number;
};

export type AssetMarkerPoint = {
  readonly time: number;
  readonly position: "aboveBar" | "belowBar" | "inBar";
  readonly color: string;
  readonly shape: "circle" | "square" | "arrowUp" | "arrowDown";
  readonly text: string;
};

// Legacy types kept for portfolio-total history (wrapped format)
export type PortfolioAssetHistoryResponse = AssetHistoryPoint[];
export type PortfolioMarkersResponse = AssetMarkerPoint[];

export type BackendMarker = {
  readonly time: number;
  readonly type: "BUY" | "SELL";
  readonly price?: number;
  readonly quantity?: number;
  readonly total?: number;
  readonly label?: string;
};

// ADR-0044 F3: opt-in wrapper for the per-asset history, requested with
// `Accept: application/vnd.portfolio.v2+json`. `series[].value` is already in
// the user's presentation currency (converted with each day's FX, same rule as
// /me/portfolio/history), and `meta.currency` is the real currency of the
// series — read it to label the axis, never assume it. This mirrors the
// backend contract; it is NOT a frontend-inferred field.
export type AssetHistoryMeta = {
  readonly symbol: string;
  readonly range: ChartRange;
  readonly currency: string;
  readonly valueKind: "POSITION_VALUE" | (string & {});
  readonly points: number;
  readonly presentation?: {
    readonly baseCurrency: string;
    readonly displayCurrency: string;
    readonly fxRate: number;
    readonly rateProvider: string | null;
    readonly rateAsOf: string | null;
  };
};

export type AssetHistoryV2Response = {
  readonly meta: AssetHistoryMeta;
  readonly series: readonly TimeValuePoint[];
  readonly markers?: readonly BackendMarker[];
};
