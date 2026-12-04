import type { PlaywrightTestConfig } from "@playwright/test";

/**
 * Shared web server for every local Playwright config (functional, a11y,
 * responsive, visual). The smoke config targets a deployed URL instead.
 *
 * E2E runs against a production build (`next build` + `next start`), not
 * `next dev`. Dev compiles each route on first visit and unloads it after
 * 60 s idle; under 2 workers that compile landed inside "visible / URL within
 * 10 s" assertions and made the suite flake on timing rather than behaviour.
 * A production build compiles once, up front, and serves every route fast.
 *
 * - Dedicated port (3100) so a `next dev` on :3000 is never reused by mistake.
 * - Dedicated dist dir (.next-e2e) so the build never clobbers `.next` (dev)
 *   or `.next-build` (CI artifact / build:isolated).
 * - Set PLAYWRIGHT_BASE_URL to skip the server and test an existing URL.
 */
export const E2E_PORT = 3100;

export const E2E_BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${E2E_PORT}`;

export const e2eWebServer: PlaywrightTestConfig["webServer"] = process.env
  .PLAYWRIGHT_BASE_URL
  ? undefined
  : {
      command: `npm run build && npm run start -- --port ${E2E_PORT}`,
      url: `http://localhost:${E2E_PORT}`,
      reuseExistingServer: !process.env.CI,
      // Includes the production build (a few minutes on a cold cache).
      timeout: 600_000,
      env: {
        NEXT_OUTPUT_DIR: ".next-e2e",
        // Baked in at build time; must match the port the app is served on.
        NEXT_PUBLIC_APP_URL: `http://localhost:${E2E_PORT}`,
      },
    };
