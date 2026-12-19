import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import type { PortfolioEntry } from "@/features/portfolio/types/portfolio.types";

vi.mock("@/features/market/api/get-dividend-growth", () => ({
  getDividendGrowth: async (symbol: string) => ({
    symbol,
    annualDividends: [{ year: 2025, totalDps: 0.04 }],
    cagr1y: null,
    cagr3y: null,
    cagr5y: null,
    cagr10y: null,
    currency: "USD",
    eligibilityStatus: "PAYS",
    nextDividend: null,
  }),
}));
vi.mock("@/components/portfolio/my-dividends-table", () => ({ MyDividendsTable: () => null }));

import { DividendsPanel } from "../dividends-panel";

function nvda(portfolioEntryId: string, positionCurrency: string, totalQuantity: number) {
  return {
    portfolioEntryId,
    assetSymbol: "NVDA",
    assetType: "STOCK",
    positionCurrency,
    totalQuantity,
    currentValue: totalQuantity * 127,
  } as unknown as PortfolioEntry;
}

describe("DividendsPanel", () => {
  afterEach(() => vi.restoreAllMocks());

  // ADR-0052 R6: a position is portfolio + symbol + currency, so one portfolio
  // can hold the same symbol twice (e.g. NVDA bought in MXN and in USD).
  it("keys each position by its id, not its symbol", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { container } = renderWithIntl(
      <QueryClientProvider client={client}>
        <DividendsPanel entries={[nvda("pe-mxn", "MXN", 2), nvda("pe-usd", "USD", 3)]} displayCurrency="USD" />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(container.textContent).toContain("NVDA"));
    const duplicateKey = consoleError.mock.calls.some((args) => String(args[0]).includes("same key"));
    expect(duplicateKey).toBe(false);
  });
});
