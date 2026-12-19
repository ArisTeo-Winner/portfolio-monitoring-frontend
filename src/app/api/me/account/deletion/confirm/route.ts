import { NextRequest, NextResponse } from "next/server";
import { endpoints } from "@/lib/api/endpoints";
import {
  callDeletionBackend,
  forwardDeletionResponse,
  deletionServiceUnavailable,
} from "@/lib/api/account-deletion-bff";

// ADR-0060 step 4 (confirm with the 6-digit OTP). Authenticated: forwards ONLY
// { code } (the code is never logged). On 202 DELETION_PENDING every session is
// revoked backend-side, so this route drops the first-party `cpm.rt` cookie in
// the same response — the client teardown is atomic.
export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const code = typeof record?.code === "string" ? record.code : null;
  if (code === null) {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const backend = await callDeletionBackend(endpoints.accountDeletion.confirm, {
    method: "POST",
    authorization,
    body: { code },
  });
  if (!backend) return deletionServiceUnavailable();

  return forwardDeletionResponse(backend, { dropRefreshCookieOn2xx: true });
}
