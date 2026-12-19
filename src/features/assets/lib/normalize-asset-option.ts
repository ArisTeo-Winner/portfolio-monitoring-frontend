import { normalizeAssetType } from "@/lib/utils/asset";
import type { AssetOption } from "@/features/assets/types/asset.types";

export type RawAssetOption = Partial<AssetOption> & {
  id?: string;
  asset_id?: string;
  asset_symbol?: string;
  asset_name?: string;
  asset_type?: string;
  logo_url?: string | null;
  supported_for_transactions?: boolean;
};

// ADR-0041 listing fields arrive camelCase from the backend; keep a trimmed
// upper-cased copy (or undefined when absent) so downstream code can rely on a
// stable shape. Empty strings collapse to undefined — an absent listing field
// must never be mistaken for a real value (e.g. a blank currency defaulting a
// toggle).
function normalizeMeta(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().toUpperCase();
  return trimmed ? trimmed : undefined;
}

export function normalizeAssetOption(item: RawAssetOption): AssetOption {
  const symbol = (item.symbol ?? item.asset_symbol ?? "").trim().toUpperCase();
  const name = (item.name ?? item.asset_name ?? symbol).trim();
  const assetType = normalizeAssetType(item.assetType ?? item.asset_type ?? "CRYPTO");

  return {
    assetId: (item.assetId ?? item.asset_id ?? item.id ?? symbol).trim(),
    symbol,
    name,
    assetType,
    logoUrl: item.logoUrl ?? item.logo_url ?? null,
    supportedForTransactions: item.supportedForTransactions ?? item.supported_for_transactions ?? true,
    suggestedPrice: item.suggestedPrice,
    exchange: normalizeMeta(item.exchange),
    mic: normalizeMeta(item.mic),
    country: normalizeMeta(item.country),
    currency: normalizeMeta(item.currency),
  };
}
