import type { ReactElement, ReactNode } from "react";
import { render, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider, type Messages } from "next-intl";
import en from "../../messages/en.json";
import es from "../../messages/es.json";

// The JSON imports are typed with widened strings, while `Messages` (from the
// generated es.d.json.ts) uses literal types; both catalogs share the same keys.
const catalogs = { es, en } as unknown as Record<"es" | "en", Messages>;

type Locale = keyof typeof catalogs;

/**
 * Renders a component that uses next-intl with the real catalog of `locale`
 * (default "es"). Tests assert on the shipped copy, so a missing or renamed key
 * fails here instead of in production.
 */
export function renderWithIntl(
  ui: ReactElement,
  { locale = "es", ...options }: { locale?: Locale } & Omit<RenderOptions, "wrapper"> = {},
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper, ...options });
}

/** `wrapper` for renderHook when the hook under test calls next-intl. */
export function createIntlWrapper(locale: Locale = "es") {
  return function IntlWrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  };
}
