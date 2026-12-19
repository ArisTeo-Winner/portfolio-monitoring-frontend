import {
  parseTerminologyBundle,
  type TerminologyBundle,
  type TerminologyContextQuery,
} from "../contract";
import { TERMINOLOGY_SNAPSHOTS } from "./registry.generated";

/**
 * Build-time fallback for a cold start while the Terminology Service is down
 * (ADR-0049). Snapshots are real 200 responses saved by
 * `npm run terminology:snapshot` — never hand-written or derived from the UI
 * catalogs, so a draft or forbidden term cannot slip in. Each one is
 * re-validated against the contract before use.
 */
export function snapshotKey(query: TerminologyContextQuery): string {
  return `${query.locale}:${query.domain}:${query.assetClass ?? ""}`;
}

export function findTerminologySnapshot(
  query: TerminologyContextQuery,
): TerminologyBundle | null {
  const snapshots = TERMINOLOGY_SNAPSHOTS as Record<string, unknown>;
  // Snapshots cover locale × domain without assetClass. For an asset-class
  // context, the general bundle of the same locale/domain is the closest real
  // copy (general variants only) — better than failing the screen.
  const raw =
    snapshots[snapshotKey(query)] ??
    snapshots[snapshotKey({ ...query, assetClass: undefined })];
  return raw === undefined ? null : parseTerminologyBundle(raw);
}
