import createMiddleware from "next-intl/middleware";
import { type NextRequest } from "next/server";

import { buildContentSecurityPolicy } from "@/lib/security/content-security-policy";
import { routing } from "@/i18n/routing";

/**
 * Mints a cryptographically-random, base64-encoded nonce for a single request.
 * Uses the Web Crypto `getRandomValues` available in the Edge runtime.
 */
function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

// ADR-0048: locale routing (sub-path /es, /en). Composed below with the CSP.
const intlMiddleware = createMiddleware(routing);

/**
 * Single middleware that does two jobs per request:
 *  1. Locale routing via next-intl (redirect `/` → `/es`, rewrite `/es/...`).
 *  2. Content-Security-Policy with a per-request nonce.
 *
 * Order matters: the nonce is written onto the *request* headers first, so
 * next-intl forwards it on its rewrite and Next.js reads it to stamp the nonce
 * onto its inline hydration scripts. The CSP is then set on the *response* so
 * the browser actually enforces it.
 */
export function middleware(request: NextRequest) {
  const nonce = generateNonce();
  const contentSecurityPolicy = buildContentSecurityPolicy(nonce);

  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", contentSecurityPolicy);

  const response = intlMiddleware(request);

  response.headers.set("Content-Security-Policy", contentSecurityPolicy);

  return response;
}

/*
 * Static asset extensions that bypass the middleware (see the matcher below).
 *
 * Deliberately an allow-list of real asset types instead of "anything with a
 * dot": page routes can legitimately contain dots — stock tickers such as
 * `BRK.B` in `/es/portfolio/BRK.B` — and those pages still need locale routing
 * and the per-request CSP nonce. Today the app serves `/favicon.ico` and
 * `/icon.svg`; the rest cover images, fonts and crawler files added to
 * `public/` later. JS/CSS/JSON bundles all live under `/_next`, which is
 * excluded on its own.
 */
export const config = {
  // Run on everything except API route handlers (`/api/...`), Next internals
  // (`/_next/...`) and static asset files. This covers both locale routing and
  // the CSP for HTML documents. Must stay a string literal: Next.js reads the
  // matcher statically at build time.
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|.*\\.(?:ico|png|svg|jpg|jpeg|gif|webp|avif|bmp|txt|xml|webmanifest|woff|woff2|ttf|otf|map)$).*)",
  ],
};

