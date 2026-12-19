import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args) }));

import { getPortfolio, invalidatePortfolioCache } from "../get-portfolio";

describe("getPortfolio scope (ADR-0052 F3)", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    invalidatePortfolioCache();
  });

  it("sends portfolioId and keeps one cache per scope", async () => {
    apiRequest.mockImplementation(async (path: string) => [{ path }]);

    const crypto = await getPortfolio({ scope: { portfolioId: "pf-crypto" } });
    const main = await getPortfolio({ scope: { portfolioId: "pf-main" } });
    const again = await getPortfolio({ scope: { portfolioId: "pf-crypto" } });

    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(apiRequest.mock.calls[0][0]).toBe("/api/v1/me/portfolio?portfolioId=pf-crypto");
    expect(apiRequest.mock.calls[1][0]).toBe("/api/v1/me/portfolio?portfolioId=pf-main");
    expect(again).toBe(crypto);
    expect(main).not.toBe(crypto);
  });

  it("asks for Overview implicitly without a scope", async () => {
    apiRequest.mockResolvedValue([]);
    await getPortfolio();
    expect(apiRequest.mock.calls[0][0]).toBe("/api/v1/me/portfolio");
  });
});
