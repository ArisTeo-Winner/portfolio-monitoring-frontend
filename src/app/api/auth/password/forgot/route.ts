import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { endpoints } from "@/lib/api/endpoints";

// Same-origin proxy for the password-recovery request. The backend always
// answers 202 (no account enumeration); this route forwards the body as-is and
// preserves the rate-limit Retry-After header. It intentionally logs nothing:
// the email is PII and must not leak into server logs.
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${env.apiBaseUrl}${endpoints.auth.passwordForgot}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "Password reset service unavailable" }, { status: 503 });
  }

  const raw = await backendResponse.text();
  const payload = tryParseJson(raw);

  const forwarded = NextResponse.json(payload ?? {}, { status: backendResponse.status });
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
