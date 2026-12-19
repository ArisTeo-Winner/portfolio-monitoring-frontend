import { NextRequest, NextResponse } from "next/server";
import { endpoints } from "@/lib/api/endpoints";
import {
  callDeletionBackend,
  forwardDeletionResponse,
  deletionServiceUnavailable,
} from "@/lib/api/account-deletion-bff";

// ADR-0060 step 6 (cancel by email link). PUBLIC: forwards ONLY { token } (never
// logged). 204 → the account is back to ACTIVE and the backend does NOT sign the
// user in, so the cookie is left untouched.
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

  const backend = await callDeletionBackend(endpoints.accountDeletion.cancel, {
    method: "POST",
    body: { token },
  });
  if (!backend) return deletionServiceUnavailable();

  return forwardDeletionResponse(backend);
}
