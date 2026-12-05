import type { ReactNode } from "react";
import { ProtectedShell } from "@/components/layout/protected-shell";
import { TerminologyProvider } from "@/features/terminology";
import { getTerminologyBundles, isTerminologyLocale } from "@/features/terminology/server/get-terminology";
import { routing } from "@/i18n/routing";

export default async function ProtectedLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = isTerminologyLocale(rawLocale) ? rawLocale : (routing.defaultLocale as "es" | "en");
  // ADR-0051: financial labels for the portfolio screens are read on the server
  // (cache → service → build snapshot) and hydrated, so they are on first paint.
  const bundles = await getTerminologyBundles(locale, ["portfolio"]);

  return (
    <TerminologyProvider bundles={bundles} locale={locale}>
      <ProtectedShell>{children}</ProtectedShell>
    </TerminologyProvider>
  );
}
