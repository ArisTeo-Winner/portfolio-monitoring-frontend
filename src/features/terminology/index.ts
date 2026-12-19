/**
 * Public API of the terminology feature (ADR-0051). Other features import only
 * from here; server/, generated/ and snapshot/ are internal (ESLint enforces it).
 * Server components use `@/features/terminology/server/get-terminology`.
 */
export type { ConceptId } from "./concept-id";
export { isConceptId, isConceptIdFormat } from "./concept-id";
export { TERMINOLOGY_CONTRACT_VERSION } from "./generated/concept-ids";
export type {
  TerminologyAssetClass,
  TerminologyBundle,
  TerminologyContextQuery,
  TerminologyDomain,
  TerminologyLocale,
  TerminologyTerm,
} from "./contract";
export { createTermLookup, inSentence, type TermLookup } from "./term-lookup";
export { useTerminology } from "./hooks/use-terminology";
export { TerminologyProvider, useTerms } from "./provider";
