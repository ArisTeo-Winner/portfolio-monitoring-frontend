import { NextRequest, NextResponse } from "next/server";
import { endpoints } from "@/lib/api/endpoints";
import {
  callDeletionBackend,
  forwardDeletionResponse,
  deletionServiceUnavailable,
} from "@/lib/api/account-deletion-bff";

// ADR-0060 step 5 (confirm by email link). PUBLIC: no Bearer — the user may be
// anonymous or on another device. Forwards ONLY { token } (never logged). On 202
// DELETION_PENDING sessions are revoked, so the cookie is dropped in case the
// link was opened in the logged-in browser.
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const token = typeof record?.token === "string" ? record.token : null;
  if (!token) {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const backend = await callDeletionBackend(endpoints.accountDeletion.confirmLink, {
    method: "POST",
    body: { token },
  });
  if (!backend) return deletionServiceUnavailable();

  return forwardDeletionResponse(backend, { dropRefreshCookieOn2xx: true });
}
