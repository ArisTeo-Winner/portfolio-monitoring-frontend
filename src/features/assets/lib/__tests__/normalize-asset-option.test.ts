import { describe, expect, it } from "vitest";
import { normalizeAssetOption } from "@/features/assets/lib/normalize-asset-option";

describe("normalizeAssetOption — ADR-0041 listing metadata", () => {
  it("carries exchange/mic/country/currency, upper-cased", () => {
    const option = normalizeAssetOption({
      assetId: "bimboa:xmex",
      symbol: "bimboa",
      name: "Grupo Bimbo S.A.B. de C.V.",
      assetType: "STOCK",
      logoUrl: null,
      supportedForTransactions: true,
      exchange: "bmv",
      mic: "xmex",
      country: "mx",
      currency: "mxn",
    });

    expect(option).toMatchObject({
      assetId: "bimboa:xmex",
      symbol: "BIMBOA",
      exchange: "BMV",
      mic: "XMEX",
      country: "MX",
      currency: "MXN",
    });
  });

  it("leaves listing fields undefined when absent (pre-ADR-0041 backend)", () => {
    const option = normalizeAssetOption({
      symbol: "NVDA",
      name: "NVIDIA",
      assetType: "STOCK",
    });

    expect(option.exchange).toBeUndefined();
    expect(option.mic).toBeUndefined();
    expect(option.country).toBeUndefined();
    expect(option.currency).toBeUndefined();
  });

  it("collapses blank listing fields to undefined so they never default a toggle", () => {
    const option = normalizeAssetOption({
      symbol: "NVDA",
      name: "NVIDIA",
      assetType: "STOCK",
      exchange: "   ",
      currency: "",
    });

    expect(option.exchange).toBeUndefined();
    expect(option.currency).toBeUndefined();
  });

  it("keeps the same ticker on two exchanges as distinct assetIds (SIC dual-listing)", () => {
    const us = normalizeAssetOption({ assetId: "nvda", symbol: "NVDA", assetType: "STOCK", mic: "XNAS", currency: "USD" });
    const mx = normalizeAssetOption({ assetId: "nvda:xmex", symbol: "NVDA", assetType: "STOCK", mic: "XMEX", currency: "MXN" });

    expect(us.assetId).not.toBe(mx.assetId);
    expect(us.currency).toBe("USD");
    expect(mx.currency).toBe("MXN");
  });
});
