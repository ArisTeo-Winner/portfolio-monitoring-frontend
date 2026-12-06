/**
 * Proposed `/api/v1/me/portfolios` contract (ADR-0052 §3.1). Pending F0 sign-off
 * with the backend: if the backend changes a field, change it here and in the
 * mock (`mock/mock-portfolios-api.ts`) together.
 */

/** R11: a generated pattern or one emoji from an allow-list. Never a URL or SVG. */
export type PortfolioIcon = { type: "GENERATED" } | { type: "EMOJI"; emoji: string };

/** Lightweight totals for the sidebar. `null` while the backend cannot scope them yet. */
export type PortfolioSummary = {
  marketValue: number;
  currency: string;
  change24hPercent: number | null;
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
  summary: PortfolioSummary | null;
};

export type PortfolioListResponse = { items: Portfolio[] };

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
