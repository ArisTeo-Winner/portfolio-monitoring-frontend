"use client";

import { createContext, useContext } from "react";
import type { AssetOption } from "@/features/assets/types/asset.types";

export type OpenAddTransactionModalOptions = {
  portfolioAssetType?: string;
  portfolioName?: string;
  suggestedAssets?: AssetOption[];
  requireAssetTypeSelection?: boolean;
  /**
   * Skip the "Data Source" (auto-sync vs manual) chooser and open straight into
   * the manual entry flow (asset-class step). Used by the dashboard empty-state
   * primary CTA, where "Import" is already a separate button.
   */
  skipSourceChooser?: boolean;
  /** ADR-0052 FDR-11: where the transaction is recorded (the active portfolio, or the default in Overview). */
  targetPortfolio?: TransactionTargetPortfolio;
};

export type TransactionTargetPortfolio = { id: string; name: string };

type AddTransactionModalContextValue = {
  openAddTransactionModal: (options?: OpenAddTransactionModalOptions) => void;
};

// Single shared "Add Transaction" modal instance lives in ProtectedShell —
// pages must open it through this context instead of rendering their own
// AddTransactionModal, otherwise two independent instances can end up open
// at once (stale state in one, fresh state in the other).
const AddTransactionModalContext = createContext<AddTransactionModalContextValue | null>(null);

export const AddTransactionModalProvider = AddTransactionModalContext.Provider;

export function useAddTransactionModal() {
  const context = useContext(AddTransactionModalContext);
  if (!context) {
    throw new Error("useAddTransactionModal must be used within ProtectedShell");
  }
  return context;
}
