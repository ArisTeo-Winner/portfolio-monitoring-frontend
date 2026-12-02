import "../globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { AppProvider } from "@/providers/app-provider";
import { routing } from "@/i18n/routing";

// The CSP nonce is minted per request in `src/middleware.ts`. Next.js only
// stamps that nonce onto its inline hydration scripts when the route renders
// dynamically; a statically prerendered page freezes a stale/absent nonce and
// the browser blocks every inline script (no hydration). Forcing dynamic
// rendering keeps the header nonce and the script nonce in lockstep.
export const dynamic = "force-dynamic";

// ADR-0048: one entry per supported locale so the segment is well-typed.
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = hasLocale(routing.locales, rawLocale) ? rawLocale : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "metadata" });

  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
    title: t("title"),
    description: t("description"),
    icons: {
      icon: "/icon.svg",
      shortcut: "/icon.svg",
      apple: "/icon.svg",
    },
    // SEO: tell search engines about the per-locale URLs (hreflang).
    alternates: {
      canonical: `/${locale}`,
      languages: {
        es: "/es",
        en: "/en",
      },
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Reject an unknown locale segment instead of rendering an untranslated shell.
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // Opt the route into the request-scoped locale (needed for correct rendering).
  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body className="min-h-screen antialiased">
        <NextIntlClientProvider messages={messages}>
          <AppProvider>{children}</AppProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
