// Public API of the portfolio workspaces feature (ADR-0052). F2: UI behind
// `features.portfolioWorkspaces`; page data is not yet scoped by portfolio (F3).
export { PortfolioWorkspacesRoot, PortfolioWorkspaceSlots, usePortfolioWorkspaceUi } from "./components/portfolio-workspaces";
export { PortfolioOnboarding } from "./components/portfolio-onboarding";
export { useActivePortfolio } from "./context/active-portfolio";
export { usePortfolios } from "./api/use-portfolios";
export type { Portfolio, PortfolioScope } from "./model/portfolio.types";
export { withScope } from "./model/portfolio.rules";
export { useDataScope, type DataScope } from "./context/data-scope";
export { scopedPath } from "./model/portfolio.rules";
export { useTransactionTarget } from "./context/transaction-target";
