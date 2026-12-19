import { NextRequest } from "next/server";
import { endpoints } from "@/lib/api/endpoints";
import {
  callDeletionBackend,
  forwardDeletionResponse,
  deletionServiceUnavailable,
} from "@/lib/api/account-deletion-bff";

// ADR-0060 step 3 (resend the OTP). Authenticated, no body. The backend
// enforces the resend cadence (Retry-After, max 3); this route just replays the
// Bearer and propagates Retry-After. Does not revoke sessions.
export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  const backend = await callDeletionBackend(endpoints.accountDeletion.resend, {
    method: "POST",
    authorization,
  });
  if (!backend) return deletionServiceUnavailable();

  return forwardDeletionResponse(backend);
}
