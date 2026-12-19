"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";

type AssetTypeKey = Parameters<ReturnType<typeof useTranslations<"portfolio.assetTypes">>>[0];

/**
 * Localized name of a canonical assetType ("STOCK" → "Acciones" / "Stocks").
 * UI text belongs to the catalog (ADR-0051 D1); the backend code is data.
 * A type without a catalog entry keeps the data-layer fallback label, so a new
 * backend type still renders instead of showing a raw message key.
 */
export function useAssetTypeLabel() {
  const t = useTranslations("portfolio.assetTypes");
  return useCallback(
    (assetType: string, fallback: string) => {
      const key = assetType as AssetTypeKey;
      return t.has(key) ? t(key) : fallback;
    },
    [t],
  );
}
