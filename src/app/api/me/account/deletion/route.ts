import { NextRequest, NextResponse } from "next/server";
import { endpoints } from "@/lib/api/endpoints";
import {
  callDeletionBackend,
  forwardDeletionResponse,
  deletionServiceUnavailable,
} from "@/lib/api/account-deletion-bff";

// ADR-0060 step 1 (initiate) and step 2 (resume). Authenticated: the Bearer
// token is read from the request and replayed to the backend; it is never
// logged. POST forwards ONLY { confirmation, locale } (strict allowlist); GET
// carries no body. Neither step revokes sessions, so the cookie is untouched.

export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const confirmation = typeof record?.confirmation === "string" ? record.confirmation : null;
  const locale = typeof record?.locale === "string" ? record.locale : null;
  if (confirmation === null || locale === null) {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const backend = await callDeletionBackend(endpoints.accountDeletion.request, {
    method: "POST",
    authorization,
    body: { confirmation, locale },
  });
  if (!backend) return deletionServiceUnavailable();

  return forwardDeletionResponse(backend);
}

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  const backend = await callDeletionBackend(endpoints.accountDeletion.request, {
    method: "GET",
    authorization,
  });
  if (!backend) return deletionServiceUnavailable();

  return forwardDeletionResponse(backend);
}
