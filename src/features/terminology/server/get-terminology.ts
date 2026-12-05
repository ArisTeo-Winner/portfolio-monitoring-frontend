import type { TerminologyContextQuery } from "../contract";
import { createTermLookup, type TermLookup } from "../term-lookup";
import {
  TerminologyUnavailableError,
  terminologyClient,
} from "./terminology-client";

/**
 * Server components: read the bundle in-process (no HTTP hop to our own BFF).
 * With the service down and no copy or snapshot, the screen still renders and
 * each label resolves to undefined; the caller shows its fallback.
 */
export async function getTerminology(
  query: TerminologyContextQuery,
): Promise<TermLookup> {
  try {
    const { bundle } = await terminologyClient.getBundle(query);
    return createTermLookup(bundle);
  } catch (error) {
    if (error instanceof TerminologyUnavailableError)
      return createTermLookup(null);
    throw error;
  }
}
