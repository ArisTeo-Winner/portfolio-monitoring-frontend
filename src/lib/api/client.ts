import { env, ensureClientRuntimeConfig } from "@/lib/config/env";
import { ApiError, localizedErrorMessage, type ProblemDetails } from "@/lib/api/problem-details";
import { endpoints } from "@/lib/api/endpoints";
import { expireSession, markDeletionPending, persistSession, readSession } from "@/features/auth/lib/session";

// body accepts FormData too — doApiRequest below branches on `instanceof FormData`
// to skip JSON.stringify/Content-Type for uploads.
type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  auth?: boolean;
  // When true, `path` is a same-origin BFF route (e.g. /api/me/transactions) and
  // must NOT be prefixed with the backend origin. The bearer token is still
  // attached and 401 → refresh handling still applies.
  sameOrigin?: boolean;
};

// ── Concurrent-refresh queue ──────────────────────────────────────────────────
// Ensures that when multiple 401 responses arrive simultaneously only ONE
// refresh request is issued. All other callers wait in the queue and are
// resolved/rejected once the single refresh attempt completes.

let _isRefreshing = false;
type QueueEntry = { resolve: (ok: boolean) => void };
const _refreshQueue: QueueEntry[] = [];

function enqueueRefresh(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    _refreshQueue.push({ resolve });
  });
}

function flushRefreshQueue(ok: boolean): void {
  _refreshQueue.splice(0).forEach(({ resolve }) => resolve(ok));
}

// ─────────────────────────────────────────────────────────────────────────────

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return doApiRequest<T>(path, options, true);
}

/**
 * Like apiRequest, but sends a FormData body (e.g. file uploads) instead of
 * JSON. The browser sets the multipart Content-Type/boundary itself, so it
 * must never be forced here.
 */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: Omit<RequestOptions, "body"> = {},
): Promise<T> {
  return doApiRequest<T>(path, { ...options, body: formData }, true);
}

async function doApiRequest<T>(
  path: string,
  options: RequestOptions,
  allowRefresh: boolean,
): Promise<T> {
  ensureClientRuntimeConfig();

  const headers = new Headers(options.headers ?? {});
  const { accessToken } = options.auth ? readSession() : { accessToken: null };
  const isFormData = options.body instanceof FormData;

  if (!isFormData && !headers.has("Content-Type") && options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const requestUrl = options.sameOrigin ? path : `${env.apiBaseUrl}${path}`;
  const response = await fetch(requestUrl, {
    ...options,
    headers,
    body:
      options.body === undefined
        ? undefined
        : options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body),
    cache: "no-store",
    // Required: sends the HttpOnly refresh-token cookie on every backend request.
    // Without this the browser silently omits the cookie and silent refresh fails.
    // Public routes may opt out explicitly (e.g. terminology, ADR-0051 S3).
    credentials: options.credentials ?? "include",
  });

  const raw = await response.text();
  const payload = raw ? safeJsonParse(raw) : null;

  if (!response.ok) {
    const protectedUnauthorized = shouldHandleProtectedUnauthorized(response.status, path, options);

    if (protectedUnauthorized && allowRefresh) {
      const refreshed = await tryRefreshSession();
      if (refreshed) {
        return doApiRequest<T>(path, options, false);
      }
    }

    if (protectedUnauthorized) {
      expireSession();
    }

    const problem = isProblemDetails(payload) ? payload : undefined;
    throw new ApiError(response.status, localizedErrorMessage(response.status), problem);
  }

  return payload as T;
}

function shouldHandleProtectedUnauthorized(status: number, path: string, options: RequestOptions) {
  return status === 401 && options.auth === true && !isRefreshExcludedPath(path);
}

function isRefreshExcludedPath(path: string) {
  return (
    path === endpoints.auth.login ||
    path === endpoints.auth.register ||
    path === endpoints.auth.logout ||
    path === endpoints.auth.refresh
  );
}

/**
 * Silent session refresh.
 *
 * Calls the backend directly — NOT the BFF proxy.  The browser automatically
 * includes the HttpOnly refresh-token cookie because of `credentials: "include"`.
 *
 * Concurrent callers: only one refresh request is issued at a time.
 * All others wait in the queue and are resolved once the first call settles.
 */
export async function tryRefreshSession(): Promise<boolean> {
  // If a refresh is already in flight, wait for it instead of starting another.
  if (_isRefreshing) {
    return enqueueRefresh();
  }

  _isRefreshing = true;
  try {
    const response = await fetch(endpoints.bff.refresh, {
      method: "POST",
      cache: "no-store",
      // Same-origin BFF call: the browser sends the HttpOnly `cpm.rt` cookie,
      // and the BFF replays it to the backend via X-Refresh-Token.
      credentials: "same-origin",
    });

    if (!response.ok) {
      // ADR-0060 D7: the BFF turns a backend 403 ACCOUNT_DELETION_PENDING into a
      // 403 with that errorCode (cookie already dropped). Flag it so the ensuing
      // expireSession routes to the deletion-pending notice, not session-expired.
      if (response.status === 403 && (await isDeletionPending(response))) {
        markDeletionPending();
      }
      flushRefreshQueue(false);
      return false;
    }

    const payload = (await response.json()) as Record<string, unknown>;
    if (typeof payload?.accessToken !== "string") {
      flushRefreshQueue(false);
      return false;
    }

    persistSession(payload.accessToken);
    flushRefreshQueue(true);
    return true;
  } catch {
    flushRefreshQueue(false);
    return false;
  } finally {
    _isRefreshing = false;
  }
}

async function isDeletionPending(response: Response): Promise<boolean> {
  try {
    const body = (await response.clone().json()) as Record<string, unknown>;
    return body?.errorCode === "ACCOUNT_DELETION_PENDING";
  } catch {
    return false;
  }
}

function safeJsonParse(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/**
 * RFC 9457 Problem Details guard.
 * Requires at least a `status` (number) and one of `title` or `detail` (string).
 */
function isProblemDetails(value: unknown): value is ProblemDetails {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["status"] === "number" &&
    (typeof v["title"] === "string" || typeof v["detail"] === "string")
  );
}
