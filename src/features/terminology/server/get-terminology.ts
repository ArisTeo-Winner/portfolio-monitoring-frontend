import {
  TERMINOLOGY_LOCALES,
  type TerminologyBundle,
  type TerminologyContextQuery,
  type TerminologyDomain,
  type TerminologyLocale,
} from "../contract";
import { createTermLookup, type TermLookup } from "../term-lookup";
import { TerminologyUnavailableError, terminologyClient } from "./terminology-client";

async function readBundle(query: TerminologyContextQuery): Promise<TerminologyBundle | null> {
  try {
    return (await terminologyClient.getBundle(query)).bundle;
  } catch (error) {
    if (error instanceof TerminologyUnavailableError) return null;
    throw error;
  }
}

/**
 * Server components: read the bundle in-process (no HTTP hop to our own BFF).
 * With the service down and no copy or snapshot, the screen still renders and
 * each label resolves to undefined; the caller shows its fallback.
 */
export async function getTerminology(query: TerminologyContextQuery): Promise<TermLookup> {
  return createTermLookup(await readBundle(query));
}

export function isTerminologyLocale(value: string): value is TerminologyLocale {
  return (TERMINOLOGY_LOCALES as string[]).includes(value);
}

/**
 * Layouts: bundles to hydrate into <TerminologyProvider>. Same cache,
 * single-flight and fallback chain as the BFF route.
 */
export async function getTerminologyBundles(
  locale: TerminologyLocale,
  domains: TerminologyDomain[],
): Promise<Partial<Record<TerminologyDomain, TerminologyBundle | null>>> {
  const bundles = await Promise.all(domains.map((domain) => readBundle({ locale, domain })));
  return Object.fromEntries(domains.map((domain, i) => [domain, bundles[i]]));
}
