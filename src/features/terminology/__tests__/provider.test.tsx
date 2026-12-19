import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TerminologyProvider, useTerms } from "..";
import { makeBundle } from "./fixtures";

function wrapper(bundle = makeBundle()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <TerminologyProvider bundles={{ portfolio: bundle }} locale="es">
          {children}
        </TerminologyProvider>
      </QueryClientProvider>
    );
  };
}

describe("TerminologyProvider + useTerms", () => {
  // Restore only what we touch: unstubAllGlobals would also drop the
  // localStorage stub installed by src/test/setup.ts.
  afterEach(() => vi.restoreAllMocks());

  it("serves the server-hydrated bundle on first render without a request", () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    const { result } = renderHook(() => useTerms("portfolio"), { wrapper: wrapper() });

    expect(result.current.label("fin.pnl.allTime")).toBe("Ganancia/pérdida total");
    expect(result.current.isLoading).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails loudly outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useTerms("portfolio"))).toThrow(/TerminologyProvider/);
  });
});
