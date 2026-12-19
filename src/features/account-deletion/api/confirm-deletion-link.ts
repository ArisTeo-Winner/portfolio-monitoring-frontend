import { endpoints } from "@/lib/api/endpoints";
import type { DeletionPending } from "@/features/account-deletion/types";
import {
  callDeletionBff,
  errorCodeOf,
  parsePending,
  toApiError,
} from "@/features/account-deletion/api/_client";

export type ConfirmLinkResult =
  | { status: "pending"; pending: DeletionPending }
  | { status: "invalid" };

/**
 * ADR-0060 step 5. Confirms the deletion from the email link's single-use token
 * (public, no Bearer). The token is read from the URL on the client and stripped
 * right away; this only fires on an explicit click, never on load. 202 →
 * "pending"; 400 ACCOUNT_DELETION_LINK_INVALID → "invalid" (generic unusable-link
 * copy); anything else throws for the standard error/retry message.
 */
export async function confirmAccountDeletionLink(token: string): Promise<ConfirmLinkResult> {
  const res = await callDeletionBff(endpoints.bff.accountDeletionConfirmLink, {
    method: "POST",
    body: { token },
  });

  if (res.ok) {
    return { status: "pending", pending: parsePending(res.body) };
  }
  if (res.status === 400 && errorCodeOf(res) === "ACCOUNT_DELETION_LINK_INVALID") {
    return { status: "invalid" };
  }
  throw toApiError(res);
}
