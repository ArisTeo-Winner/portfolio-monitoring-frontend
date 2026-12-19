import { clearSession } from "@/features/auth/lib/session";

/**
 * ADR-0060 D6. Runs once the account enters DELETION_PENDING (via the code or the
 * email link). The BFF has already dropped the `cpm.rt` cookie on that response,
 * so here we clear the in-memory access token (this also broadcasts logout to
 * other tabs). The "scheduled" notice is then rendered on a surface that no
 * longer depends on the session. Fail-safe: nothing here can throw.
 */
export function teardownAfterDeletion(): void {
  clearSession();
}
