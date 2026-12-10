import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import {
  normalizeTransactionAssetType,
  normalizeTransactionResponse,
  type RawTransactionResponse,
} from "@/features/transactions/lib/normalize-transaction-response";
import type { TransactionDetailsResponse, TransactionResponse } from "@/features/transactions/types/transaction.types";
import { serializeScope } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

type TransactionFilters = {
  assetSymbol?: string;
  assetType?: string;
  transactionType?: string;
  /** ADR-0052 F3: the active portfolio. Omitted = Overview during the transition. */
  scope?: PortfolioScope;
};

export async function getUserTransactions(filters: TransactionFilters = {}) {
  const params = new URLSearchParams();

  if (filters.assetSymbol) params.set("assetSymbol", filters.assetSymbol);
  if (filters.transactionType) params.set("transactionType", filters.transactionType);
  if (filters.scope) params.set("portfolioId", serializeScope(filters.scope));

  const query = params.toString();
  // Same-origin BFF proxy: forwards to the backend and enriches crypto logoUrl
  // server-side, so the icon shipped in each row is already correct.
  const endpoint = query ? `${endpoints.bff.transactions}?${query}` : endpoints.bff.transactions;
  const data = await apiRequest<TransactionResponse[]>(endpoint, { auth: true, sameOrigin: true });
  const normalizedData = data.map((transaction) => normalizeTransactionResponse(transaction as RawTransactionResponse));

  if (filters.assetType) {
    const normalizedFilter = normalizeTransactionAssetType(filters.assetType, filters.assetSymbol ?? "");
    return normalizedData.filter(
      (transaction) => normalizeTransactionAssetType(transaction.assetType, transaction.assetSymbol) === normalizedFilter,
    );
  }

  return normalizedData;
}

export async function getTransactionDetails(transactionId: string) {
  return apiRequest<TransactionDetailsResponse>(endpoints.transactions.details(transactionId), {
    auth: true,
  });
}
