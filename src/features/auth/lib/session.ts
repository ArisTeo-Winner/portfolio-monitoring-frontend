import { getAccessToken, setAccessToken, clearSessionStore } from "@/state/session.store";

const SESSION_EXPIRED_REDIRECT = "/login?session_expired=1";
const DELETION_PENDING_REDIRECT = "/login?account_deletion_pending=1";

// ADR-0060 D7: set when a silent refresh learns the account is in the deletion
// grace window (403 ACCOUNT_DELETION_PENDING). It steers the next expireSession
// to the "deletion pending" notice instead of the generic session-expired one.
let deletionPending = false;

export function persistSession(accessToken: string): void {
  setAccessToken(accessToken);
}

export function clearSession(): void {
  clearSessionStore();
}

/** Flag the current teardown as caused by a pending account deletion (D7). */
export function markDeletionPending(): void {
  deletionPending = true;
}

export function expireSession(): void {
  clearSession();
  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.replace(deletionPending ? DELETION_PENDING_REDIRECT : SESSION_EXPIRED_REDIRECT);
  }
}

export function readSession(): { accessToken: string | null } {
  return { accessToken: getAccessToken() };
}
