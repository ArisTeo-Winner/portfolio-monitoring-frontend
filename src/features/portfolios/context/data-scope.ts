"use client";

import { features } from "@/lib/config/features";
import { scopeKey } from "../model/portfolio.rules";
import type { PortfolioScope } from "../model/portfolio.types";
import { useOptionalActivePortfolio } from "./active-portfolio";

export type DataScope = {
  /** Sent as `portfolioId`; undefined means "do not scope" (flag off, or no workspace manager on the page). */
  scope: PortfolioScope | undefined;
  /** Goes in every React Query key, so each scope keeps its own warm cache (ADR-0052 §3.2). */
  key: string;
  /** False while the default portfolio is still unknown: scoped queries wait. */
  ready: boolean;
};

const UNSCOPED: DataScope = { scope: undefined, key: "unscoped", ready: true };

/** The scope data queries must use on this page (ADR-0052 F3). */
export function useDataScope(): DataScope {
  const ctx = useOptionalActivePortfolio();
  if (!features.portfolioWorkspaces || !ctx) return UNSCOPED;
  return { scope: ctx.scope, key: scopeKey(ctx.scope), ready: ctx.ready };
}
