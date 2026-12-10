"use client";

import { useMemo } from "react";
import { features } from "@/lib/config/features";
import { OVERVIEW } from "../model/portfolio.rules";
import { useOptionalActivePortfolio } from "./active-portfolio";

/**
 * Where a new transaction is recorded (ADR-0052 FDR-11): the active portfolio,
 * or the default one while Overview is active (Overview is virtual and cannot
 * hold transactions). Undefined with the flag off or outside the workspace
 * manager: the request then omits `portfolioId` and the backend uses the default.
 */
export function useTransactionTarget(): { id: string; name: string } | undefined {
  const ctx = useOptionalActivePortfolio();
  const target = !features.portfolioWorkspaces || !ctx
    ? undefined
    : ctx.scope === OVERVIEW
      ? ctx.portfolios.find((p) => p.isDefault)
      : ctx.portfolio;
  const id = target?.id;
  const name = target?.name;
  return useMemo(() => (id && name !== undefined ? { id, name } : undefined), [id, name]);
}
