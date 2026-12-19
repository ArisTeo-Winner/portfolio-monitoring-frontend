import { endpoints } from "@/lib/api/endpoints";
import type { DeletionPending } from "@/features/account-deletion/types";
import { callDeletionBff, parsePending, toApiError } from "@/features/account-deletion/api/_client";

/**
 * ADR-0060 step 4. Confirms the deletion with the 6-digit OTP. On success the
 * backend revokes every session and returns DELETION_PENDING (scheduledFor +
 * gracePeriodDays); the caller then runs the session teardown. Errors throw an
 * ApiError: 400 ACCOUNT_DELETION_CODE_INVALID carries `errors: ["attemptsRemaining=N"]`,
 * 409 NO_ACTIVE_CHALLENGE means the challenge is gone (restart).
 */
export async function confirmAccountDeletion(code: string): Promise<DeletionPending> {
  const res = await callDeletionBff(endpoints.bff.accountDeletionConfirm, {
    method: "POST",
    auth: true,
    body: { code },
  });

  if (res.ok) {
    return parsePending(res.body);
  }
  throw toApiError(res);
}
