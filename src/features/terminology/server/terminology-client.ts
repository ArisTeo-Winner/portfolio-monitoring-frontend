import { env } from "@/lib/config/env";
import {
  TERMINOLOGY_REGION,
  parseTerminologyBundle,
  readTerminologyProblem,
  type TerminologyBundle,
  type TerminologyContextQuery,
  type TerminologyErrorCode,
} from "../contract";
import { findTerminologySnapshot } from "../snapshot";

/**
 * Server-side (BFF) client for the Terminology Service (ADR-0049). Never import
 * it from a client component: the browser talks to /api/terminology instead.
 *
 * - One cache entry per context URL. Within `max-age` (300 s) the entry is
 *   served without a request; after that it is revalidated with If-None-Match
 *   (304 → keep the entry, no body).
 * - Single-flight: concurrent calls for the same URL share one upstream
 *   request. The rate limit is 600/min per IP and the BFF leaves through one
 *   IP, so it is effectively global for the app (ADR-0049 D6).
 * - 429 honours Retry-After: no upstream calls until it elapses.
 * - Any failure (429, 503, network, timeout, a body that breaks the v1
 *   contract) serves the last good copy; with none, the build snapshot; with
 *   neither, TerminologyUnavailableError. Never a partial bundle.
 * - Logs carry only errorCode/traceId/status — no payloads.
 */

export type TerminologySource =
  | "live" // fresh 200 from the service
  | "cache" // cached entry still within max-age, no request made
  | "revalidated" // 304: cached entry confirmed by the service
  | "stale" // service failed; last good copy served
  | "snapshot"; // service failed and no copy in memory; build snapshot served

export type TerminologyResult = {
  bundle: TerminologyBundle;
  source: TerminologySource;
};

export class TerminologyUnavailableError extends Error {
  readonly errorCode: TerminologyErrorCode | null;

  constructor(errorCode: TerminologyErrorCode | null) {
    super("Terminology bundle unavailable and no fallback copy exists");
    this.name = "TerminologyUnavailableError";
    this.errorCode = errorCode;
  }
}

type CacheEntry = {
  bundle: TerminologyBundle;
  etag: string | null;
  storedAt: number;
};

type Failure = {
  errorCode: TerminologyErrorCode | null;
  traceId: string | null;
  status: number | null;
  reason: string;
};

export type TerminologyClientDeps = {
  fetch?: typeof fetch;
  now?: () => number;
  baseUrl?: string;
  maxAgeMs?: number;
  timeoutMs?: number;
  snapshot?: (query: TerminologyContextQuery) => TerminologyBundle | null;
  warn?: (message: string) => void;
};

const DEFAULT_MAX_AGE_MS = 300_000; // Cache-Control: max-age=300
const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_RETRY_AFTER_MS = 60_000;

export function buildTerminologyUrl(
  baseUrl: string,
  query: TerminologyContextQuery,
): string {
  // Built from an allowlist, never from the caller's raw query: the service
  // answers 400 to any unknown or repeated parameter. Fixed key order keeps a
  // single cache URL per context.
  const params = new URLSearchParams();
  params.set("locale", query.locale);
  params.set("domain", query.domain);
  params.set("region", TERMINOLOGY_REGION);
  if (query.assetClass) params.set("assetClass", query.assetClass);
  return `${baseUrl}/api/v1/terminology?${params.toString()}`;
}

export function createTerminologyClient(deps: TerminologyClientDeps = {}) {
  const doFetch = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;
  const baseUrl = deps.baseUrl ?? env.apiBaseUrl;
  const maxAgeMs = deps.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const snapshot = deps.snapshot ?? findTerminologySnapshot;
  const warn = deps.warn ?? ((message: string) => console.warn(message));

  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<TerminologyResult>>();
  let blockedUntil = 0;

  function fallback(
    url: string,
    query: TerminologyContextQuery,
    failure: Failure,
  ): TerminologyResult {
    warn(
      `[terminology] ${failure.reason} status=${failure.status ?? "-"} errorCode=${failure.errorCode ?? "-"} traceId=${failure.traceId ?? "-"}`,
    );
    const cached = cache.get(url);
    if (cached) return { bundle: cached.bundle, source: "stale" };
    const fromSnapshot = snapshot(query);
    if (fromSnapshot) return { bundle: fromSnapshot, source: "snapshot" };
    throw new TerminologyUnavailableError(failure.errorCode);
  }

  async function readProblem(response: Response) {
    try {
      return readTerminologyProblem(await response.json());
    } catch {
      return { errorCode: null, traceId: null };
    }
  }

  async function request(
    url: string,
    query: TerminologyContextQuery,
  ): Promise<TerminologyResult> {
    if (now() < blockedUntil) {
      return fallback(url, query, {
        errorCode: "TERMINOLOGY_RATE_LIMIT_EXCEEDED",
        traceId: null,
        status: 429,
        reason: "rate limited, waiting for Retry-After",
      });
    }

    const cached = cache.get(url);
    const headers: Record<string, string> = { accept: "application/json" };
    if (cached?.etag) headers["if-none-match"] = cached.etag;

    let response: Response;
    try {
      response = await doFetch(url, {
        headers,
        cache: "no-store", // this module owns caching; avoid a second layer
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return fallback(url, query, {
        errorCode: null,
        traceId: null,
        status: null,
        reason: "network error or timeout",
      });
    }

    if (response.status === 304 && cached) {
      cache.set(url, {
        ...cached,
        etag: response.headers.get("etag") ?? cached.etag,
        storedAt: now(),
      });
      return { bundle: cached.bundle, source: "revalidated" };
    }

    if (response.status === 200) {
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return fallback(url, query, {
          errorCode: null,
          traceId: null,
          status: 200,
          reason: "invalid JSON body",
        });
      }
      const bundle = parseTerminologyBundle(payload);
      if (!bundle) {
        // Includes a major other than 1 under /api/v1: a contract violation.
        return fallback(url, query, {
          errorCode: null,
          traceId: null,
          status: 200,
          reason: "body violates contract v1",
        });
      }
      cache.set(url, {
        bundle,
        etag: response.headers.get("etag"),
        storedAt: now(),
      });
      return { bundle, source: "live" };
    }

    const problem = await readProblem(response);
    if (response.status === 429) {
      const retryAfterSeconds = Number(response.headers.get("retry-after"));
      blockedUntil =
        now() +
        (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : DEFAULT_RETRY_AFTER_MS);
    }
    return fallback(url, query, {
      ...problem,
      status: response.status,
      reason:
        response.status === 304
          ? "304 without a cached copy"
          : "upstream error",
    });
  }

  async function getBundle(
    query: TerminologyContextQuery,
  ): Promise<TerminologyResult> {
    const url = buildTerminologyUrl(baseUrl, query);

    const cached = cache.get(url);
    if (cached && now() - cached.storedAt < maxAgeMs) {
      return { bundle: cached.bundle, source: "cache" };
    }

    const pending = inFlight.get(url);
    if (pending) return pending;

    const promise = request(url, query).finally(() => inFlight.delete(url));
    inFlight.set(url, promise);
    return promise;
  }

  return { getBundle };
}

/** Process-wide instance used by the BFF route and server components. */
export const terminologyClient = createTerminologyClient();
