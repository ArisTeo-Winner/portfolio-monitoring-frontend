import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createIntlWrapper } from "@/test/intl";
import { useAssetTypeLabel } from "../use-asset-type-label";

describe("useAssetTypeLabel", () => {
  it("translates a canonical assetType from the catalog (es)", () => {
    const { result } = renderHook(() => useAssetTypeLabel(), { wrapper: createIntlWrapper("es") });
    expect(result.current("STOCK", "Stock")).toBe("Acciones");
    expect(result.current("GOV_BOND", "Gov Bond")).toBe("Bonos gubernamentales");
  });

  it("translates a canonical assetType from the catalog (en)", () => {
    const { result } = renderHook(() => useAssetTypeLabel(), { wrapper: createIntlWrapper("en") });
    expect(result.current("STOCK", "Stock")).toBe("Stocks");
  });

  it("keeps the fallback for a type the catalog does not know, never the raw key", () => {
    const { result } = renderHook(() => useAssetTypeLabel(), { wrapper: createIntlWrapper("es") });
    expect(result.current("WARRANT", "Warrant")).toBe("Warrant");
  });
});
