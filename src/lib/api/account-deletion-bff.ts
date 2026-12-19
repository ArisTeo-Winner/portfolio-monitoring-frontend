/**
 * Server-only helpers shared by the account-deletion BFF route handlers
 * (ADR-0060). They proxy to the backend's `account-deletion.v1` endpoints and:
 *
 *  - NEVER log the Bearer token, the OTP code, or the link token.
 *  - NEVER forward the backend `traceId` or raw `detail` to the browser — on an
 *    error only `{ status, errorCode, errors }` crosses back (D9 S2/S5).
 *  - Drop the first-party `cpm.rt` cookie on the steps where the contract revokes
 *    every session (confirm and confirm-link), so the client teardown is atomic.
 */
import { NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { REFRESH_TOKEN_COOKIE } from "@/lib/api/bff-cookies";

type ForwardInit = {
  method: "GET" | "POST";
  /** The browser's `Authorization: Bearer …` header, replayed to the backend. */
  authorization?: string | null;
  /** JSON body to forward (already allowlisted by the caller). */
  body?: unknown;
};

/** Perform the upstream call; returns `null` when the backend is unreachable. */
export async function callDeletionBackend(
  backendPath: string,
  init: ForwardInit,
): Promise<Response | null> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.authorization) headers["Authorization"] = init.authorization;

  try {
    return await fetch(`${env.apiBaseUrl}${backendPath}`, {
      method: init.method,
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    return null;
  }
}

type ForwardOptions = {
  /** When true, a 2xx response clears the first-party refresh cookie. */
  dropRefreshCookieOn2xx?: boolean;
};

/** Map a backend response to the same-origin response the browser receives. */
export async function forwardDeletionResponse(
  backend: Response,
  options: ForwardOptions = {},
): Promise<NextResponse> {
  if (backend.status === 204) {
    const res = new NextResponse(null, { status: 204 });
    if (options.dropRefreshCookieOn2xx) res.cookies.delete(REFRESH_TOKEN_COOKIE);
    return res;
  }

  const raw = await backend.text();
  const parsed = tryParseJson(raw);

  // Success bodies (CHALLENGE_SENT, DELETION_PENDING) carry data the client
  // needs; error bodies are stripped to the safe fields so `traceId`/`detail`
  // never reach the browser.
  const payload = backend.ok ? (parsed ?? {}) : sanitizeProblem(parsed);

  const res = NextResponse.json(payload, { status: backend.status });

  const retryAfter = backend.headers.get("Retry-After");
  if (retryAfter) res.headers.set("Retry-After", retryAfter);

  if (options.dropRefreshCookieOn2xx && backend.ok) {
    res.cookies.delete(REFRESH_TOKEN_COOKIE);
  }

  return res;
}

/** Controlled 503 when the backend is unreachable — no stack trace. */
export function deletionServiceUnavailable(): NextResponse {
  return NextResponse.json(
    { detail: "Account deletion service unavailable" },
    { status: 503 },
  );
}

function sanitizeProblem(parsed: unknown): Record<string, unknown> {
  const record =
    typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const safe: Record<string, unknown> = {};
  if (typeof record.status === "number") safe.status = record.status;
  if (typeof record.errorCode === "string") safe.errorCode = record.errorCode;
  if (Array.isArray(record.errors)) safe.errors = record.errors;
  return safe;
}

function tryParseJson(raw: string): unknown {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
