import { isConceptId, type ConceptId } from "./concept-id";
import type { TerminologyBundle, TerminologyTerm } from "./contract";

export type TermLookup = {
  /** Full term, or undefined if the concept is not in this bundle. */
  term: (id: ConceptId) => TerminologyTerm | undefined;
  /** Preferred label (`label`). */
  label: (id: ConceptId) => string | undefined;
  /** Compact label for dense tables; falls back to `label`. */
  short: (id: ConceptId) => string | undefined;
  /** Plain-text definition for tooltips. */
  definition: (id: ConceptId) => string | undefined;
};

/**
 * Read-only lookup over one validated bundle (ADR-0051 D1/D3).
 *
 * - Knows no business enum: callers pass the `*ConceptId` their owner's DTO
 *   already carries (ADR-0051 D3 / ADR-0050 D3, C1).
 * - Returns undefined for an unknown ID; the caller decides the fallback
 *   (typically "—"). Never the raw ID and never a UI-catalog label.
 * - Values are plain text by contract (S1): render them as React text nodes,
 *   never as HTML (react/no-danger is an error repo-wide).
 */
export function createTermLookup(
  bundle: TerminologyBundle | null | undefined,
): TermLookup {
  const terms = bundle?.terms ?? {};

  const term = (id: ConceptId): TerminologyTerm | undefined =>
    isConceptId(id) && Object.prototype.hasOwnProperty.call(terms, id)
      ? terms[id]
      : undefined;

  return {
    term,
    label: (id) => term(id)?.label,
    short: (id) => {
      const found = term(id);
      return found ? (found.short ?? found.label) : undefined;
    },
    definition: (id) => term(id)?.definition,
  };
}

/**
 * A label used inside a sentence ("Método: costo promedio"): lowercases the
 * first letter, except for acronyms (ETF, ISR) whose second letter is also
 * uppercase. Plain casing only; it never rewrites the label's words.
 */
export function inSentence(label: string | undefined): string | undefined {
  if (!label) return label;
  const [first, second] = label;
  if (second !== undefined && second === second.toUpperCase() && second !== second.toLowerCase()) return label;
  return first.toLowerCase() + label.slice(1);
}
