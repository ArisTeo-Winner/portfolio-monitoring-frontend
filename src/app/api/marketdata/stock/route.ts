import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { endpoints } from "@/lib/api/endpoints";

/**
 * BFF proxy for the stock quote (ADR-0041).
 *
 * The backend's GET /api/v1/marketdata/stock returns the price as PLAIN TEXT
 * and puts the quote currency in the `X-Quote-Currency` response header (MXN for
 * XMEX, USD for the US chain, GBP for London). That header is not listed in the
 * backend's CORS `Access-Control-Expose-Headers`, so a direct cross-origin call
 * from the browser can read the body but NOT the header. This same-origin proxy
 * reads the header server-side and returns a JSON envelope the client can use:
 *
 *   { "price": 59.18, "currency": "MXN" }
 *
 * `symbol` is required; `mic` (ISO 10383, e.g. XMEX) is optional and forwarded
 * verbatim to route the quote to a specific listing.
 */

export async function GET(request: NextRequest) {
  const incoming = new URL(request.url);
  const symbol = incoming.searchParams.get("symbol");
  const mic = incoming.searchParams.get("mic");

  if (!symbol) {
    return NextResponse.json({ detail: "Missing required query param: symbol" }, { status: 400 });
  }

  const backendUrl = new URL(`${env.apiBaseUrl}${endpoints.marketdata.stockPrice(symbol, mic)}`);

  // Forward the caller's bearer token; the quote endpoint authorizes on it.
  const headers: Record<string, string> = { accept: "application/json, text/plain" };
  const authorization = request.headers.get("authorization");
  if (authorization) headers.authorization = authorization;

  let backendResponse: Response;
  try {
    backendResponse = await fetch(backendUrl, { headers, cache: "no-store" });
  } catch {
    return NextResponse.json({ detail: "Market data service unavailable" }, { status: 503 });
  }

  const raw = (await backendResponse.text()).trim();

  if (!backendResponse.ok) {
    // Propagate the status verbatim (esp. 401) so the client's refresh flow reacts.
    return new NextResponse(raw, {
      status: backendResponse.status,
      headers: { "content-type": backendResponse.headers.get("content-type") ?? "application/json" },
    });
  }

  // The body may be a bare number ("59.18") or a JSON number; strip quotes just
  // in case a provider wraps it.
  const price = Number(raw.replace(/^"|"$/g, ""));
  const currency = backendResponse.headers.get("x-quote-currency")?.trim().toUpperCase() || "USD";

  if (!Number.isFinite(price)) {
    return NextResponse.json({ detail: "Quote returned a non-numeric price" }, { status: 502 });
  }

  return NextResponse.json({ price, currency });
}
