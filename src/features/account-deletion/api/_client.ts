// Internal transport for the account-deletion ports (ADR-0060). Every port goes
// through the same-origin BFF (never the backend origin). Raw fetch (not
// `apiRequest`) so the port can read `Retry-After` on a 429. The access token is
// attached as a Bearer header on the authenticated steps and forwarded by the
// BFF; the code and the link token travel in the JSON body, never in the URL.
import { ApiError, localizedErrorMessage } from "@/lib/api/problem-details";
import { readSession } from "@/features/auth/lib/session";
import { tryRefreshSession } from "@/lib/api/client";
import type { DeletionChallenge, DeletionPending } from "@/features/account-deletion/types";

export type DeletionResponse = {
  status: number;
  ok: boolean;
  body: Record<string, unknown> | null;
  retryAfterSeconds?: number;
};

export async function callDeletionBff(
  path: string,
  init: { method: "GET" | "POST"; auth?: boolean; body?: unknown },
): Promise<DeletionResponse> {
  const first = await sendDeletionRequest(path, init);
  // The access token is short-lived and the code screen stays open for minutes:
  // renew it once on a 401, like apiRequest does, before giving up.
  if (first.status !== 401 || !init.auth) return first;
  if (!(await tryRefreshSession())) return first;
  return sendDeletionRequest(path, init);
}

async function sendDeletionRequest(
  path: string,
  init: { method: "GET" | "POST"; auth?: boolean; body?: unknown },
): Promise<DeletionResponse> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.auth) {
    const { accessToken } = readSession();
    if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  }

  const response = await fetch(path, {
    method: init.method,
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    credentials: "same-origin",
  });

  const raw = await response.text();
  const body = raw ? (tryParseJson(raw) as Record<string, unknown> | null) : null;
  const retryAfterHeader = response.headers.get("Retry-After");
  const wait = retryAfterHeader ? Number(retryAfterHeader) : NaN;

  return {
    status: response.status,
    ok: response.ok,
    body,
    retryAfterSeconds: Number.isFinite(wait) ? wait : undefined,
  };
}

export function toApiError(res: DeletionResponse): ApiError {
  return new ApiError(res.status, localizedErrorMessage(res.status), res.body ?? undefined, res.retryAfterSeconds);
}

export function errorCodeOf(res: DeletionResponse): string | null {
  return typeof res.body?.errorCode === "string" ? res.body.errorCode : null;
}

export function parseChallenge(body: Record<string, unknown> | null): DeletionChallenge {
  return {
    maskedEmail: asString(body?.maskedEmail),
    expiresInSeconds: asNumber(body?.expiresInSeconds),
    resendAvailableInSeconds: asNumber(body?.resendAvailableInSeconds),
    resendsRemaining: asNumber(body?.resendsRemaining),
  };
}

export function parsePending(body: Record<string, unknown> | null): DeletionPending {
  return {
    scheduledFor: asString(body?.scheduledFor),
    gracePeriodDays: asNumber(body?.gracePeriodDays),
  };
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function tryParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
