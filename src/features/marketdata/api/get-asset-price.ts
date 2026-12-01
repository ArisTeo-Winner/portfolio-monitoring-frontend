import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";

type CryptoPriceResponse = {
  symbol: string;
  assetType: string;
  price: {
    amount: number | string;
    currency: string;
  };
  asOf: string;
  provider: string;
};

export type StockQuote = { price: number; currency: string };

/**
 * ADR-0041 stock/ETF quote. Goes through the same-origin BFF proxy
 * (endpoints.bff.stock) so the client can read the quote currency, which the
 * backend returns in the `X-Quote-Currency` header (not CORS-exposed on the
 * direct call). Pass `mic` (ISO 10383, e.g. XMEX) to route to a specific
 * listing; omit it for the US-by-ticker behavior.
 */
export async function getStockQuote(symbol: string, mic?: string | null): Promise<StockQuote> {
  const params = new URLSearchParams({ symbol });
  if (mic) params.set("mic", mic);
  return apiRequest<StockQuote>(`${endpoints.bff.stock}?${params.toString()}`, {
    auth: true,
    sameOrigin: true,
  });
}

export async function getAssetPrice(symbol: string, assetType: string, mic?: string | null): Promise<number> {
  const normalizedType = assetType.trim().toUpperCase();

  if (normalizedType === "CRYPTO") {
    const response = await apiRequest<CryptoPriceResponse>(endpoints.marketdata.cryptoPrice(symbol), { auth: true });
    return Number(response.price.amount);
  }

  if (normalizedType === "STOCK" || normalizedType === "STOCKS" || normalizedType === "ETF") {
    const { price } = await getStockQuote(symbol, mic);
    return price;
  }

  if (normalizedType === "INDEX") {
    throw new Error("Live pricing for indices is not available yet.");
  }

  throw new Error(`Unsupported asset type for live pricing: ${assetType}`);
}
