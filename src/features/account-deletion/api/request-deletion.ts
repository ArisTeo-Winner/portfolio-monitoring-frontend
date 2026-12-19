import { endpoints } from "@/lib/api/endpoints";
import type { DeletionChallenge } from "@/features/account-deletion/types";
import { callDeletionBff, parseChallenge, toApiError } from "@/features/account-deletion/api/_client";

/**
 * ADR-0060 step 1. Starts the deletion by sending the exact confirmation phrase
 * and the active locale; on success the backend emails a 6-digit OTP and returns
 * the challenge metadata. Errors throw an ApiError whose `problem.errorCode` the
 * caller maps (EMAIL_NOT_VERIFIED, ACCOUNT_DELETION_INVALID_STATE,
 * ACCOUNT_DELETION_CONFIRMATION_MISMATCH, VALIDATION_FAILED, 429 + Retry-After).
 */
export async function requestAccountDeletion(
  confirmation: string,
  locale: string,
): Promise<DeletionChallenge> {
  const res = await callDeletionBff(endpoints.bff.accountDeletion, {
    method: "POST",
    auth: true,
    body: { confirmation, locale },
  });

  if (res.ok) {
    return parseChallenge(res.body);
  }
  throw toApiError(res);
}
