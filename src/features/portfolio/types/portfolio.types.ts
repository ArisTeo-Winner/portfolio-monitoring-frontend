import type { PresentationEnvelope } from "@/features/portfolio/types/presentation.types";

/**
 * One position's share in each portfolio, only in Overview (ADR-0052 FDR-04).
 * The contract types these as strings while the rest of the entry is numeric
 * (open point B with the backend), so read them with `Number(...)`.
 */
export type PortfolioBreakdownItem = {
  portfolioId: string;
  quantity: number | string;
  marketValue: number | string;
};

/**
 * `GET /me/portfolio` and `/me/portfolio/{symbol}` (contract
 * `portfolio-workspaces.openapi.yaml`, PortfolioEntryResponse). The backend
 * serializes BigDecimal as JSON numbers.
 */
export type PortfolioEntry = {
  /** Null in Overview: an aggregated row has no single entry (use the symbol as key). */
  portfolioEntryId: string | null;
  /** Legacy field the UI never reads; the backend may drop it (FDRS §2.5). */
  userId?: string;
  assetSymbol: string;
  assetType: string;
  totalQuantity: number;
  totalInvested: number;
  averagePricePerUnit: number;
  lastTransactionPrice: number;
  currentValue: number;
  totalProfitLoss: number;
  lastUpdated: string;
  createdAt: string;
  updatedAt: string;
  marketStatus?: string | null;
  /** FDR-08 (P1): market reference price; null when the backend has none. */
  lastPrice?: number | null;
  lastPriceAsOf?: string | null;
  change24hPercent?: number | null;
  /** Overview only: the position split by portfolio. Absent or empty in one portfolio. */
  portfolios?: PortfolioBreakdownItem[];
  // ADR-0010: present when the backend applied a presentation currency. Redundant
  // across entries (same value); read from any. Absent on pre-ADR-0010 backends.
  presentation?: PresentationEnvelope;
};
