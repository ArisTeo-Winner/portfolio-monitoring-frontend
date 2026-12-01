export type AssetOption = {
  assetId: string;
  symbol: string;
  name: string;
  assetType: string;
  logoUrl: string | null;
  supportedForTransactions: boolean;
  suggestedPrice?: number;
  // ADR-0041 listing metadata. Present on rows returned by /assets/search once
  // the backend ships the Google-Finance-style contract; absent (undefined) on
  // pre-ADR-0041 backends and on crypto/bonds. Program defensively: never assume
  // these exist.
  //   exchange: short display name — "BMV" | "NASDAQ" | "NYSE" | "OTC" | "LSE"
  //   mic:      ISO 10383 market identifier — "XMEX" | "XNAS" | …; drives &mic= on
  //             the price call. null/undefined = quote without a mic (US by ticker).
  //   country:  ISO-2 — "MX" | "US" | "GB"
  //   currency: listing currency — "MXN" | "USD" | "GBX" (London, pence). Seeds the
  //             operation-currency default (USD/MXN toggle); GBX is not registrable
  //             from the form yet.
  exchange?: string | null;
  mic?: string | null;
  country?: string | null;
  currency?: string | null;
};

export type AssetSearchResponse = {
  items: AssetOption[];
  total: number;
  query: string;
};
