/**
 * Build-time feature flags (NEXT_PUBLIC_*, inlined by Next.js).
 *
 * - `portfolioWorkspaces` (ADR-0052 F2): the user-defined portfolio workspaces
 *   (sidebar, create/edit/delete, active-portfolio context) replace the
 *   asset-type sidebar on /portfolio. Off by default until the backend ships
 *   `/api/v1/me/portfolios` (F1) and totals parity is validated (F4).
 * - `portfoliosApiMock`: serve `/me/portfolios` from an in-memory mock in the
 *   browser instead of the backend, so F2 can be exercised before F1. Never
 *   enable it in a deployed environment.
 */
export const features = {
  portfolioWorkspaces: process.env.NEXT_PUBLIC_FF_PORTFOLIO_WORKSPACES === "true",
  portfoliosApiMock: process.env.NEXT_PUBLIC_PORTFOLIOS_API_MOCK === "true",
} as const;
