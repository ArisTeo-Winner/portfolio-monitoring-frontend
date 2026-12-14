import { endpoints } from "@/lib/api/endpoints";
import { ApiError, localizedErrorMessage } from "@/lib/api/problem-details";
import type { ForgotPasswordPayload } from "@/features/auth/types/auth.types";

/**
 * Requests a password-reset email. The backend answers 202 whether or not the
 * address exists (no account enumeration), so the caller shows the same neutral
 * confirmation on success. Validation (400) and rate-limit (429) errors still
 * surface so the form can react; 429 carries Retry-After for the UI wording.
 */
export async function requestPasswordReset(payload: ForgotPasswordPayload): Promise<void> {
  const response = await fetch(endpoints.bff.passwordForgot, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (response.ok) {
    return;
  }

  const raw = await response.text();
  const body = tryParseJson(raw) as Record<string, unknown> | null;

  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After");
    const wait = retryAfter ? Number(retryAfter) : undefined;
    const seconds = wait && Number.isFinite(wait) ? wait : undefined;
    throw new ApiError(429, localizedErrorMessage(429), body ?? undefined, seconds);
  }

  throw new ApiError(response.status, localizedErrorMessage(response.status), body ?? undefined);
}

function tryParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
