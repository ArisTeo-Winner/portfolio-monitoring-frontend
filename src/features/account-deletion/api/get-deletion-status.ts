import { endpoints } from "@/lib/api/endpoints";
import type { DeletionChallenge } from "@/features/account-deletion/types";
import { callDeletionBff, parseChallenge } from "@/features/account-deletion/api/_client";

/**
 * ADR-0060 step 2 (resume). Lets a reloaded settings page pick the code screen
 * back up if an OTP challenge is still active. Best-effort: 204 (no request) and
 * any error resolve to `null` so a resume never hard-fails the page — the user
 * simply starts over from the danger zone.
 */
export async function getDeletionStatus(): Promise<DeletionChallenge | null> {
  const res = await callDeletionBff(endpoints.bff.accountDeletion, {
    method: "GET",
    auth: true,
  });

  if (res.status === 204) return null;
  if (res.ok) return parseChallenge(res.body);
  return null;
}
