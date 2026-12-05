"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getTerminologyBundle } from "../api/get-terminology-bundle";
import type { TerminologyBundle, TerminologyContextQuery } from "../contract";
import { createTermLookup } from "../term-lookup";

// Mirrors the service policy (max-age=300); labels change in months, so no
// refetch on focus. One query per context, shared by every component.
const STALE_TIME_MS = 5 * 60 * 1000;

/**
 * Terms for one context. `initialBundle` (from the server render, see
 * TerminologyProvider) seeds the cache so labels are there on first paint and
 * no request is made until it goes stale.
 */
export function useTerminology(query: TerminologyContextQuery, initialBundle?: TerminologyBundle | null) {
  const result = useQuery({
    queryKey: ["terminology", query.locale, query.domain, query.assetClass ?? null],
    queryFn: ({ signal }) => getTerminologyBundle(query, signal),
    staleTime: STALE_TIME_MS,
    refetchOnWindowFocus: false,
    ...(initialBundle ? { initialData: initialBundle } : {}),
  });

  const lookup = useMemo(() => createTermLookup(result.data), [result.data]);
  return {
    ...lookup,
    isLoading: result.isLoading,
    isError: result.isError,
    version: result.data?.version,
  };
}
