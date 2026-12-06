// @vitest-environment node
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

import { config, middleware } from "@/middleware";

/**
 * Security F6 + ADR-0048: the middleware sets the per-request CSP nonce and
 * runs next-intl locale routing. Its matcher must not skip page routes that
 * contain a dot (stock tickers like BRK.B), while static assets, Next internals
 * and API route handlers stay out of it.
 */
function matches(url: string): boolean {
  return unstable_doesMiddlewareMatch({ config, url });
}

describe("middleware matcher", () => {
  it.each([
    "/",
    "/es",
    "/es/portfolio",
    "/es/portfolio/BRK.B",
    "/en/portfolio/BF.B",
    "/es/portfolio/AAPL",
    "/portfolio/BRK.B",
    "/es/settings",
    // Only the exact `api` / `_next` segments are excluded, not any prefix.
    "/apple",
    "/_nextgen",
  ])("runs on page route %s", (url) => {
    expect(matches(url)).toBe(true);
  });

  it.each([
    "/favicon.ico",
    "/icon.svg",
    "/logo.png",
    "/images/hero.webp",
    "/fonts/inter.woff2",
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
  ])("skips static asset %s", (url) => {
    expect(matches(url)).toBe(false);
  });

  it.each([
    "/api",
    "/api/auth/login",
    "/api/v1/portfolio/BRK.B",
    "/_next/static/chunks/main.js",
    "/_next/static/css/app.css",
    "/_next/image",
  ])("skips API route / Next internal %s", (url) => {
    expect(matches(url)).toBe(false);
  });
});

describe("middleware on a dotted ticker route", () => {
  it("sets the CSP header and keeps the requested locale for /es/portfolio/BRK.B", () => {
    const response = middleware(new NextRequest("http://localhost:3000/es/portfolio/BRK.B"));

    const csp = response.headers.get("Content-Security-Policy");
    expect(csp).toBeTruthy();
    expect(csp).toMatch(/script-src[^;]*'nonce-[A-Za-z0-9+/=]+'/);

    // A request that already carries a supported locale prefix passes through
    // (no redirect) with the resolved locale and the nonce forwarded to the
    // render as request headers.
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("x-middleware-request-x-next-intl-locale")).toBe("es");
    expect(csp).toContain(`'nonce-${response.headers.get("x-middleware-request-x-nonce")}'`);
  });

  it("resolves the en locale for /en/portfolio/BRK.B", () => {
    const response = middleware(new NextRequest("http://localhost:3000/en/portfolio/BRK.B"));

    expect(response.headers.get("Content-Security-Policy")).toBeTruthy();
    expect(response.headers.get("x-middleware-request-x-next-intl-locale")).toBe("en");
  });

  it("redirects an unprefixed dotted ticker route to the default locale with a CSP", () => {
    const response = middleware(new NextRequest("http://localhost:3000/portfolio/BRK.B"));

    expect(response.headers.get("Content-Security-Policy")).toBeTruthy();
    expect(response.headers.get("location")).toBe("http://localhost:3000/es/portfolio/BRK.B");
  });
});
