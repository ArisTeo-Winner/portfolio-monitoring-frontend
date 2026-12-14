import { endpoints } from "@/lib/api/endpoints";
import { ApiError, localizedErrorMessage } from "@/lib/api/problem-details";
import type { ResetPasswordPayload } from "@/features/auth/types/auth.types";

/**
 * Consumes the single-use reset token and sets the new password. On success the
 * backend returns 204 and revokes every session, so the caller must send the
 * user back to login. Errors map by `problem.errorCode` at the call site:
 * PASSWORD_RESET_TOKEN_INVALID (invalid/expired/used) and VALIDATION_ERROR.
 */
export async function resetPassword(payload: ResetPasswordPayload): Promise<void> {
  const response = await fetch(endpoints.bff.passwordReset, {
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
