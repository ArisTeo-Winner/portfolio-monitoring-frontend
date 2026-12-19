import { endpoints } from "@/lib/api/endpoints";
import { ApiError, localizedErrorMessage } from "@/lib/api/problem-details";

type VerifyLinkResult = "verified" | "invalid";

/**
 * Consumes the single-use email-verification magic-link token via the same-origin
 * BFF proxy. The token is read on the client from the URL and stripped right away
 * (see VerifyEmailLinkForm); verification only fires on an explicit click, never
 * on load, because email antivirus scanners prefetch links and would burn a
 * one-time token.
 *
 * 204 → "verified" (also when the email was already verified). A 400 with
 * errorCode EMAIL_VERIFICATION_LINK_INVALID (invalid/expired/used) OR
 * VALIDATION_ERROR (malformed token) → "invalid": both mean an unusable link and
 * get the same generic copy. 429 (+ Retry-After) and anything else throw so the
 * caller shows the standard error / retry message. This endpoint does NOT log the
 * user in.
 */
export async function verifyEmailLink(token: string): Promise<VerifyLinkResult> {
  const response = await fetch(endpoints.bff.emailVerifyLink, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
    cache: "no-store",
  });

  if (response.ok) {
    return "verified";
  }

  const raw = await response.text();
  const body = tryParseJson(raw) as Record<string, unknown> | null;
  const errorCode = typeof body?.errorCode === "string" ? body.errorCode : null;

  if (
    response.status === 400 &&
    (errorCode === "EMAIL_VERIFICATION_LINK_INVALID" || errorCode === "VALIDATION_ERROR")
  ) {
    return "invalid";
  }

  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After");
    const wait = retryAfter ? Number(retryAfter) : NaN;
    throw new ApiError(429, localizedErrorMessage(429), body ?? undefined, Number.isFinite(wait) ? wait : undefined);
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
