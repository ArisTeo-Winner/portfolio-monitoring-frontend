import { endpoints } from "@/lib/api/endpoints";
import type { DeletionChallenge } from "@/features/account-deletion/types";
import { callDeletionBff, parseChallenge, toApiError } from "@/features/account-deletion/api/_client";

/**
 * ADR-0060 step 3. Re-sends the OTP email and returns the refreshed challenge
 * (new resend cadence). Throws an ApiError for 409
 * ACCOUNT_DELETION_NO_ACTIVE_CHALLENGE (caller restarts) and 429 + Retry-After.
 */
export async function resendAccountDeletion(): Promise<DeletionChallenge> {
  const res = await callDeletionBff(endpoints.bff.accountDeletionResend, {
    method: "POST",
    auth: true,
  });

  if (res.ok) {
    return parseChallenge(res.body);
  }
  throw toApiError(res);
}
