import { z } from "zod";
import bundleJsonSchema from "../../../contracts/terminology/terminology-bundle.v1.schema.json";
import type { components, operations } from "./generated/terminology.v1";

/**
 * Terminology Service contract v1 (ADR-0049). Nothing here is hand-written:
 * types come from the OpenAPI YAML (openapi-typescript) and the runtime
 * validator is built from the JSON Schema — both vendored under
 * contracts/terminology/ by `npm run terminology:contract`.
 */
export type TerminologyBundle = components["schemas"]["TerminologyBundle"];
export type TerminologyTerm = components["schemas"]["Term"];
export type TerminologyProblem = components["schemas"]["ProblemDetail"];
export type TerminologyErrorCode = TerminologyProblem["errorCode"];

type BundleQuery = operations["getTerminologyBundle"]["parameters"]["query"];
export type TerminologyLocale = BundleQuery["locale"];
export type TerminologyDomain = BundleQuery["domain"];
export type TerminologyAssetClass = NonNullable<BundleQuery["assetClass"]>;

/**
 * What the app may ask for. `region` and `level` are not choices: the BFF
 * always sends region=MX (ADR-0049 D6) and v1 only has level=default.
 */
export type TerminologyContextQuery = {
  locale: TerminologyLocale;
  domain: TerminologyDomain;
  assetClass?: TerminologyAssetClass;
};

// Enumerations read from the vendored schema, so the BFF route validates the
// browser's query against the same values the backend accepts.
const contextProperties = bundleJsonSchema.properties.context.properties;
export const TERMINOLOGY_LOCALES = contextProperties.locale
  .enum as TerminologyLocale[];
export const TERMINOLOGY_DOMAINS = contextProperties.domain
  .enum as TerminologyDomain[];
export const TERMINOLOGY_ASSET_CLASSES =
  contextProperties.assetClass.enum.filter(
    (value): value is TerminologyAssetClass => value !== null,
  );

/** ADR-0049 D6: one cache URL per context; region-specific rules need MX. */
export const TERMINOLOGY_REGION = "MX";

/**
 * Runtime validator generated from the JSON Schema. It enforces the v1 major
 * (`version` ^1.x.y), the `fin.*` key convention, required nulls and enums.
 */
const bundleValidator = z.fromJSONSchema(
  bundleJsonSchema as Parameters<typeof z.fromJSONSchema>[0],
);

export function parseTerminologyBundle(
  payload: unknown,
): TerminologyBundle | null {
  const result = bundleValidator.safeParse(payload);
  return result.success ? (payload as TerminologyBundle) : null;
}

const KNOWN_ERROR_CODES = new Set<string>([
  "TERMINOLOGY_INVALID_CONTEXT",
  "TERMINOLOGY_INVALID_CONCEPT_ID",
  "TERMINOLOGY_CONCEPT_NOT_FOUND",
  "TERMINOLOGY_CONCEPT_RETIRED",
  "TERMINOLOGY_RATE_LIMIT_EXCEEDED",
  "TERMINOLOGY_UNAVAILABLE",
  "TERMINOLOGY_INTERNAL_ERROR",
] satisfies TerminologyErrorCode[]);

/** Reads `errorCode`/`traceId` from an RFC 9457 body; anything else is ignored. */
export function readTerminologyProblem(payload: unknown): {
  errorCode: TerminologyErrorCode | null;
  traceId: string | null;
} {
  if (typeof payload !== "object" || payload === null)
    return { errorCode: null, traceId: null };
  const { errorCode, traceId } = payload as Record<string, unknown>;
  return {
    errorCode:
      typeof errorCode === "string" && KNOWN_ERROR_CODES.has(errorCode)
        ? (errorCode as TerminologyErrorCode)
        : null,
    traceId: typeof traceId === "string" ? traceId : null,
  };
}
