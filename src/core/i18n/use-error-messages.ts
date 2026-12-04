"use client";

import { useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import type { ZodError } from "zod";
import { ApiError, getProblemMessage } from "@/lib/api/problem-details";

const LOCALIZED_STATUSES = new Set([400, 401, 403, 404, 409, 422, 429]);

/**
 * Localized user-facing error copy (ADR-0048).
 *
 * - `api(error, fallback?)`: an ApiError renders by HTTP status from
 *   `errors.http.<status>` (never the raw backend detail/title). Field-level
 *   issues the backend sends in `problem.errors` are kept as-is. Anything that
 *   is not an ApiError (network failure, thrown bug) renders `fallback`, or
 *   `errors.default` when none is given.
 * - `zod(error)`: schema messages are catalog keys in `validation.*`; length
 *   limits come from the issue itself (`minimum` / `maximum`). A message that
 *   is not a key is shown untouched.
 */
export function useErrorMessages() {
  const tErrors = useTranslations("errors");
  const tValidation = useTranslations("validation");

  const api = useCallback(
    (error: unknown, fallback?: string): string => {
      if (error instanceof ApiError) {
        if (error.problem?.errors?.length) {
          return getProblemMessage(error);
        }
        if (error.status === 429 && error.retryAfterSeconds) {
          return tErrors("tooManyAttempts", { seconds: String(error.retryAfterSeconds) });
        }
        if (LOCALIZED_STATUSES.has(error.status)) {
          return tErrors(`http.${error.status}` as "http.400");
        }
        return tErrors("default");
      }
      return fallback ?? tErrors("default");
    },
    [tErrors],
  );

  const zod = useCallback(
    (error: ZodError): string =>
      error.issues
        .map((issue) => {
          const key = issue.message;
          if (!tValidation.has(key as "required")) return key;
          const limit =
            "minimum" in issue && typeof issue.minimum === "number"
              ? issue.minimum
              : "maximum" in issue && typeof issue.maximum === "number"
                ? issue.maximum
                : undefined;
          return tValidation(key as "minChars", { count: String(limit ?? "") });
        })
        .join(" · "),
    [tValidation],
  );

  return useMemo(() => ({ api, zod }), [api, zod]);
}
