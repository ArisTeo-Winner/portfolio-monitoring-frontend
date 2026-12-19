/**
 * `/api/v1/me/portfolios` contract: backend `docs/contracts/portfolio-workspaces.openapi.yaml`
 * (OpenAPI 3.1, ADR-0052 / FDRS F0). If the backend changes a field, change it
 * here, in the in-browser mock (`mock/mock-portfolios-api.ts`) and in the E2E
 * mock (`tests/e2e/portfolio-workspaces.spec.ts`) together.
 */
import type { PresentationEnvelope } from "@/features/portfolio/types/presentation.types";


/** R11: a generated pattern or one emoji from an allow-list. Never a URL or SVG. */
export type PortfolioIcon = { type: "GENERATED" } | { type: "EMOJI"; emoji: string };

/** Lightweight totals for the sidebar. `null` while the backend cannot scope them yet. */
export type PortfolioSummary = {
  marketValue: number;
  currency: string;
  change24hPercent: number | null;
  /** Unrealized P&L in percent units (42.58 = 42.58 %). */
  unrealizedPnlPercent?: number | null;
};

/** FDR-03: Overview's total, so the panel draws from one call. */
export type OverviewSummary = {
  marketValue: number;
  currency: string;
  includedCount: number;
  totalCount: number;
};

export type Portfolio = {
  id: string;
  /** User data: displayed as text only, never interpreted or translated (R1). */
  name: string;
  icon: PortfolioIcon;
  /** 1–12, index of a theme token (R11). */
  colorToken: number;
  isDefault: boolean;
  includeInOverview: boolean;
  sortOrder: number;
  createdAt: string;
  /** FDR-02: impact shown before deleting (ADR-0052 §6.4). */
  transactionCount: number;
  positionCount: number;
  summary: PortfolioSummary | null;
};

export type PortfolioListResponse = {
  items: Portfolio[];
  total: number;
  /** R2 limit. Not shown in the UI (no limit counters). */
  max: number;
  overview: OverviewSummary;
  presentation: PresentationEnvelope;
};

/** `DELETE /me/portfolios/{id}` answers 200 with the soft-delete time (R8). */
export type DeletePortfolioResponse = { id: string; deletedAt: string };

export type CreatePortfolioRequest = {
  name: string;
  icon: PortfolioIcon;
  colorToken: number;
};

export type UpdatePortfolioRequest = Partial<CreatePortfolioRequest & { includeInOverview: boolean }>;

/** Stable error codes the UI maps to copy (ProblemDetails.errorCode). */
export const PORTFOLIO_ERROR_CODES = {
  nameTaken: "PORTFOLIO_NAME_TAKEN",
  limitReached: "PORTFOLIO_LIMIT_REACHED",
  lastPortfolio: "PORTFOLIO_LAST_ONE",
  notFound: "PORTFOLIO_NOT_FOUND",
} as const;

/** The active context: the virtual Overview or one portfolio id (ADR-0052 §2.5). */
export type PortfolioScope = "overview" | { portfolioId: string };
