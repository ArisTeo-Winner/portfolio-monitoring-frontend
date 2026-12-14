import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { endpoints } from "@/lib/api/endpoints";

// Same-origin proxy that consumes the single-use reset token. The backend
// returns 204 on success and revokes every refresh token, so the client must
// redirect to login afterwards. The request body carries the token and the new
// password — this route never logs the body.
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  // Public endpoint: reparse with a strict allowlist and forward ONLY
  // { token, newPassword }, never the raw caller payload.
  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const token = typeof record?.token === "string" ? record.token : null;
  const newPassword = typeof record?.newPassword === "string" ? record.newPassword : null;
  if (!token || !newPassword) {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }
  const forwardPayload = { token, newPassword };

  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${env.apiBaseUrl}${endpoints.auth.passwordReset}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(forwardPayload),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "Password reset service unavailable" }, { status: 503 });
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
