import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { TerminologyBundle, TerminologyContextQuery } from "../contract";

/**
 * Browser → same-origin BFF (/api/terminology). Public data: no bearer token
 * and no cookies (ADR-0051 S3), so nothing user-specific can reach the
 * Terminology Service or a shared cache. The BFF has already validated the
 * bundle against contract v1.
 */
export function getTerminologyBundle(
  query: TerminologyContextQuery,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    locale: query.locale,
    domain: query.domain,
  });
  if (query.assetClass) params.set("assetClass", query.assetClass);
  return apiRequest<TerminologyBundle>(
    `${endpoints.bff.terminology}?${params.toString()}`,
    {
      sameOrigin: true,
      credentials: "omit",
      signal,
    },
  );
}
