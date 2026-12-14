import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { endpoints } from "@/lib/api/endpoints";
import { routing } from "@/i18n/routing";

// Same-origin proxy for the password-recovery request. The backend always
// answers 202 (no account enumeration); this route preserves the rate-limit
// Retry-After header. It intentionally logs nothing: the email is PII and must
// not leak into server logs.
//
// This endpoint is public, so it reparses the body with a strict allowlist and
// forwards ONLY { email, locale } — never the raw caller payload. The `locale`
// feeds the reset-link path the backend builds ({BASE}/{locale}/reset-password),
// so it is pinned to the supported routing locales to prevent link poisoning;
// an unsupported value falls back to the default locale rather than being
// forwarded. (The backend enforces the same allowlist as defense in depth.)
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const email = typeof record?.email === "string" ? record.email : null;
  if (!email) {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }
  const requestedLocale = record?.locale;
  const locale = routing.locales.includes(requestedLocale as (typeof routing.locales)[number])
    ? (requestedLocale as string)
    : routing.defaultLocale;
  const forwardPayload = { email, locale };

  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${env.apiBaseUrl}${endpoints.auth.passwordForgot}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(forwardPayload),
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
