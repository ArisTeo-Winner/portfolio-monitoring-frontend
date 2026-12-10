import { renderHook } from "@testing-library/react";
import type { Portfolio, PortfolioScope } from "../model/portfolio.types";

const ctx = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/config/features", () => ({ features: { portfolioWorkspaces: true } }));
vi.mock("../context/active-portfolio", () => ({ useOptionalActivePortfolio: () => ctx.value }));

import { useTransactionTarget } from "../context/transaction-target";

const make = (id: string, name: string, isDefault = false) => ({ id, name, isDefault }) as Portfolio;
const main = make("pf-main", "Mi portafolio", true);
const crypto = make("pf-crypto", "Crypto");

function withScope(scope: PortfolioScope, portfolio: Portfolio | null) {
  ctx.value = { scope, portfolio, portfolios: [main, crypto] };
}

describe("useTransactionTarget (ADR-0052 FDR-11)", () => {
  it("records in the active portfolio", () => {
    withScope({ portfolioId: "pf-crypto" }, crypto);
    expect(renderHook(() => useTransactionTarget()).result.current).toEqual({ id: "pf-crypto", name: "Crypto" });
  });

  it("records in the default portfolio while Overview is active", () => {
    withScope("overview", null);
    expect(renderHook(() => useTransactionTarget()).result.current).toEqual({ id: "pf-main", name: "Mi portafolio" });
  });

  it("has no target outside the workspace manager", () => {
    ctx.value = null;
    expect(renderHook(() => useTransactionTarget()).result.current).toBeUndefined();
  });
});
