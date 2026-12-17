import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { endpoints } from "@/lib/api/endpoints";

// Same-origin proxy that consumes the single-use email-verification magic-link
// token. Public: no Bearer, no cookie — the user arrives straight from the
// email, possibly logged out. The backend returns 204 on success (also when the
// email was already verified) and does NOT establish a session. This route
// forwards ONLY { token } with a strict allowlist and NEVER logs the token
// (it is a live credential for 15 minutes).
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
  const forwardPayload = { token };

  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${env.apiBaseUrl}${endpoints.auth.emailVerifyLink}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(forwardPayload),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "Email verification service unavailable" }, { status: 503 });
  }

  // 204 No Content: success, nothing to forward.
  if (backendResponse.status === 204) {
    return new NextResponse(null, { status: 204 });
  }

  const raw = await backendResponse.text();
  const payload = tryParseJson(raw);

  const forwarded = NextResponse.json(payload ?? { detail: backendResponse.statusText }, {
    status: backendResponse.status,
  });
  const retryAfter = backendResponse.headers.get("Retry-After");
  if (retryAfter) {
    forwarded.headers.set("Retry-After", retryAfter);
  }
  return forwarded;
}

function tryParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
