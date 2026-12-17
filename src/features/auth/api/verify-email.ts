import { env } from "@/lib/config/env";
import { endpoints } from "@/lib/api/endpoints";
import { ApiError, localizedErrorMessage, type ProblemDetails } from "@/lib/api/problem-details";
import { readSession } from "@/features/auth/lib/session";

// Email verification (Part A, session-based). These call the backend directly
// with the in-memory Bearer token. We use a raw fetch rather than the shared
// apiRequest because the UI needs the `Retry-After` header on 429 (apiRequest
// does not surface response headers) to drive the resend countdown. A 401 here
// just surfaces as an ApiError — the user has only just authenticated, and the
// shell's own getMe would redirect to /login on an expired session anyway.

type VerifyResult = "verified" | "invalid";

async function postEmail(path: string, body: Record<string, unknown>): Promise<Response> {
  const { accessToken } = readSession();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return fetch(`${env.apiBaseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "include",
  });
}

function throwApiError(response: Response, body: ProblemDetails | null): never {
  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After");
    const wait = retryAfter ? Number(retryAfter) : NaN;
    throw new ApiError(429, localizedErrorMessage(429), body ?? undefined, Number.isFinite(wait) ? wait : undefined);
  }
  throw new ApiError(response.status, localizedErrorMessage(response.status), body ?? undefined);
}

/**
 * Submits the 6-digit OTP. 204 → "verified" (also when already verified). A 400
 * with errorCode EMAIL_VERIFICATION_CODE_INVALID (bad / expired / attempts
 * exhausted — one indistinct code) → "invalid" for a generic message. Anything
 * else (429, network) throws so the caller shows the standard error copy.
 */
export async function verifyEmailCode(code: string): Promise<VerifyResult> {
  const response = await postEmail(endpoints.email.verify, { code });
  if (response.ok) return "verified";

  const body = await readProblem(response);
  if (response.status === 400 && body?.errorCode === "EMAIL_VERIFICATION_CODE_INVALID") {
    return "invalid";
  }
  throwApiError(response, body);
}

/**
 * Requests a fresh code (invalidating the previous one). 202 always on success;
 * 429 EMAIL_VERIFY_RATE_LIMIT_EXCEEDED carries Retry-After (max 3/hour).
 */
export async function resendEmailVerification(locale: "es" | "en"): Promise<void> {
  const response = await postEmail(endpoints.email.verifyResend, { locale });
  if (response.ok) return;
  throwApiError(response, await readProblem(response));
}

async function readProblem(response: Response): Promise<ProblemDetails | null> {
  try {
    const raw = await response.text();
    return raw ? (JSON.parse(raw) as ProblemDetails) : null;
  } catch {
    return null;
  }
}
