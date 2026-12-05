"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { TerminologyBundle, TerminologyDomain, TerminologyLocale } from "./contract";
import { useTerminology } from "./hooks/use-terminology";

type TerminologyContextValue = {
  locale: TerminologyLocale;
  bundles: Partial<Record<TerminologyDomain, TerminologyBundle | null>>;
};

const TerminologyContext = createContext<TerminologyContextValue | null>(null);

/**
 * Hydrates the bundles a layout read on the server (server/get-terminology),
 * so client components get their labels on first paint (ADR-0051).
 */
export function TerminologyProvider({
  locale,
  bundles,
  children,
}: TerminologyContextValue & { children: ReactNode }) {
  return <TerminologyContext.Provider value={{ locale, bundles }}>{children}</TerminologyContext.Provider>;
}

/**
 * Terms of one screen family (`TermDomain`) in the active locale. A domain the
 * layout did not hydrate is fetched from /api/terminology.
 */
export function useTerms(domain: TerminologyDomain) {
  const context = useContext(TerminologyContext);
  if (!context) {
    throw new Error("useTerms must be used inside <TerminologyProvider> (ADR-0051).");
  }
  return useTerminology({ locale: context.locale, domain }, context.bundles[domain]);
}
