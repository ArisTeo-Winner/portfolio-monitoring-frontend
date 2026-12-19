import { endpoints } from "@/lib/api/endpoints";
import { callDeletionBff, errorCodeOf, toApiError } from "@/features/account-deletion/api/_client";

export type CancelLinkResult = "cancelled" | "invalid";

/**
 * ADR-0060 step 6. Cancels a pending deletion from the email link's token
 * (public, no Bearer). 204 → "cancelled" (the account is back to ACTIVE; the
 * backend does NOT sign the user in); 400 ACCOUNT_DELETION_CANCEL_LINK_INVALID →
 * "invalid"; anything else throws. Token read from the URL and stripped on load;
 * only fires on an explicit click.
 */
export async function cancelAccountDeletion(token: string): Promise<CancelLinkResult> {
  const res = await callDeletionBff(endpoints.bff.accountDeletionCancel, {
    method: "POST",
    body: { token },
  });

  if (res.status === 204 || res.ok) {
    return "cancelled";
  }
  if (res.status === 400 && errorCodeOf(res) === "ACCOUNT_DELETION_CANCEL_LINK_INVALID") {
    return "invalid";
  }
  throw toApiError(res);
}
