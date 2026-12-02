import { defineRouting } from "next-intl/routing";

/**
 * i18n routing contract (ADR-0048). Sub-path strategy: the locale is the first
 * URL segment (`/es/...`, `/en/...`). `es` is the default and is NOT prefixed
 * away — every localized route lives under `app/[locale]`.
 *
 * Locale (UI language) is intentionally decoupled from:
 *  - presentation currency (ADR-0010 — MXN/USD), and
 *  - market/content gating (e.g. CETES only for the MX market).
 */
export const routing = defineRouting({
  locales: ["es", "en"],
  defaultLocale: "es",
});

export type AppLocale = (typeof routing.locales)[number];
