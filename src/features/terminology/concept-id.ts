import { SERVABLE_CONCEPT_IDS, type ConceptId } from "./generated/concept-ids";

/**
 * Concept IDs published by the Terminology Service (ADR-0049/0050).
 * `ConceptId` is the generated union of approved | deprecated IDs
 * (terminology-concepts.v1.json, ADR-0051 C2): a draft, retired or misspelled
 * ID fails to compile.
 */
export type { ConceptId };

const CONCEPT_ID_PATTERN = /^fin(\.[a-z][A-Za-z]*)+$/;
const CONCEPT_ID_MAX_LENGTH = 100;
const SERVABLE = new Set<string>(SERVABLE_CONCEPT_IDS);

/**
 * Format rule the service enforces (ADR-0051 S4): validate before building any
 * URL with an ID (e.g. /concepts/{conceptId}) so a crafted value can never
 * reach another path.
 */
export function isConceptIdFormat(value: unknown): value is string {
  return typeof value === "string" && value.length <= CONCEPT_ID_MAX_LENGTH && CONCEPT_ID_PATTERN.test(value);
}

/**
 * A servable concept of the vendored registry. Use it on IDs that arrive at
 * runtime (e.g. a DTO's `typeConceptId`) before treating them as `ConceptId`.
 */
export function isConceptId(value: unknown): value is ConceptId {
  return isConceptIdFormat(value) && SERVABLE.has(value);
}
