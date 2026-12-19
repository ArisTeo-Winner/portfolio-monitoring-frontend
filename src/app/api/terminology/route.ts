import { NextRequest, NextResponse } from "next/server";
import {
  TERMINOLOGY_ASSET_CLASSES,
  TERMINOLOGY_DOMAINS,
  TERMINOLOGY_LOCALES,
  type TerminologyContextQuery,
} from "@/features/terminology/contract";
import {
  TerminologyUnavailableError,
  terminologyClient,
  type TerminologySource,
} from "@/features/terminology/server/terminology-client";

/**
 * GET /api/terminology?locale=es&domain=portfolio[&assetClass=crypto]
 *
 * BFF entry point for the browser (ADR-0049): the Terminology Service is only
 * ever called server-side, with region=MX fixed (D6). The query is validated
 * against an allowlist built from the vendored contract; anything else is a
 * controlled 400, mirroring the service's strict validation.
 */
const ALLOWED_PARAMS = new Set(["locale", "domain", "assetClass"]);

// Fresh data follows the service's own policy; a fallback copy is cached
// briefly so clients pick up the live bundle soon after the service recovers.
const CACHE_FRESH = "public, max-age=300, stale-while-revalidate=86400";
const CACHE_FALLBACK = "public, max-age=60";
const FALLBACK_SOURCES: TerminologySource[] = ["stale", "snapshot"];

function badRequest() {
  return NextResponse.json(
    { error: "invalid_terminology_context" },
    { status: 400 },
  );
}

function parseQuery(
  searchParams: URLSearchParams,
): TerminologyContextQuery | null {
  for (const key of searchParams.keys()) {
    if (!ALLOWED_PARAMS.has(key) || searchParams.getAll(key).length > 1)
      return null;
  }
  const locale = searchParams.get("locale");
  const domain = searchParams.get("domain");
  const assetClass = searchParams.get("assetClass") || undefined;

  const isLocale = (TERMINOLOGY_LOCALES as string[]).includes(locale ?? "");
  const isDomain = (TERMINOLOGY_DOMAINS as string[]).includes(domain ?? "");
  const isAssetClass =
    assetClass === undefined ||
    (TERMINOLOGY_ASSET_CLASSES as string[]).includes(assetClass);
  if (!isLocale || !isDomain || !isAssetClass) return null;

  return {
    locale: locale as TerminologyContextQuery["locale"],
    domain: domain as TerminologyContextQuery["domain"],
    ...(assetClass
      ? { assetClass: assetClass as TerminologyContextQuery["assetClass"] }
      : {}),
  };
}

export async function GET(request: NextRequest) {
  const query = parseQuery(request.nextUrl.searchParams);
  if (!query) return badRequest();

  try {
    const { bundle, source } = await terminologyClient.getBundle(query);
    return NextResponse.json(bundle, {
      headers: {
        "Cache-Control": FALLBACK_SOURCES.includes(source)
          ? CACHE_FALLBACK
          : CACHE_FRESH,
        "x-terminology-source": source,
      },
    });
  } catch (error) {
    if (error instanceof TerminologyUnavailableError) {
      return NextResponse.json(
        { error: "terminology_unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }
}
