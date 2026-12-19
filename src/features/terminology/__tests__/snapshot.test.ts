// @vitest-environment node
import { describe, expect, it } from "vitest";
import { TERMINOLOGY_DOMAINS, TERMINOLOGY_LOCALES } from "../contract";
import { SERVABLE_CONCEPT_IDS, TERMINOLOGY_CONTRACT_VERSION } from "../generated/concept-ids";
import { findTerminologySnapshot } from "../snapshot";

/**
 * The build snapshot is the cold-start fallback (ADR-0049). It must be a real
 * service response that still matches the vendored contract: every
 * locale × domain present, contract-valid, servable concepts only, same
 * contract minor. Regenerate with `npm run terminology:snapshot`.
 */
const servable = new Set<string>(SERVABLE_CONCEPT_IDS);
const contexts = TERMINOLOGY_LOCALES.flatMap((locale) => TERMINOLOGY_DOMAINS.map((domain) => ({ locale, domain })));

describe("terminology build snapshot", () => {
  it.each(contexts)("$locale/$domain exists, is contract-valid and holds only servable concepts", (query) => {
    const bundle = findTerminologySnapshot(query);

    expect(bundle).not.toBeNull();
    expect(bundle!.context).toMatchObject({ locale: query.locale, domain: query.domain, region: "MX" });
    expect(bundle!.version).toBe(TERMINOLOGY_CONTRACT_VERSION);
    const ids = Object.keys(bundle!.terms);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => !servable.has(id))).toEqual([]);
  });

  it("falls back to the general bundle for an asset-class context", () => {
    const bundle = findTerminologySnapshot({ locale: "es", domain: "portfolio", assetClass: "crypto" });
    expect(bundle?.context.assetClass).toBeNull();
  });
});
