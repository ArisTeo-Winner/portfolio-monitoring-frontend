"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { usePortfolios } from "../api/use-portfolios";
import { OVERVIEW, SCOPE_PARAM, parseScope, resolveScope, serializeScope } from "../model/portfolio.rules";
import type { Portfolio, PortfolioScope } from "../model/portfolio.types";

type ActivePortfolioValue = {
  scope: PortfolioScope;
  /** The active portfolio, or null in Overview. */
  portfolio: Portfolio | null;
  portfolios: Portfolio[];
  status: "loading" | "error" | "ready";
  /**
   * The scope is final. False only while the list loads and the URL names no
   * portfolio: the default is not known yet, so scoped queries wait instead of
   * fetching Overview and then the default.
   */
  ready: boolean;
  refetch: () => void;
  setScope: (scope: PortfolioScope) => void;
};

const ActivePortfolioContext = createContext<ActivePortfolioValue | null>(null);

/**
 * ADR-0052 §3.2 / §8: the active context comes from `?portfolio=<id|overview>`.
 * When the URL names nothing, the default portfolio is active; when it names a
 * portfolio the user does not have (deleted, foreign → 404), the context falls
 * back to Overview and `onInvalidScope` lets the page show a controlled notice.
 * Switching uses `router.replace` so the shell never remounts.
 */
export function ActivePortfolioProvider({
  children,
  onInvalidScope,
}: {
  children: ReactNode;
  /**
   * Receives the portfolio id the URL named. Return `true` when the caller is
   * already navigating elsewhere (e.g. it just deleted that portfolio), so the
   * provider does not redirect to Overview over it.
   */
  onInvalidScope?: (portfolioId: string) => boolean | void;
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const query = usePortfolios();
  const portfolios = useMemo(() => query.data ?? [], [query.data]);
  const urlScope = searchParams.get(SCOPE_PARAM);
  // Optimistic switch: the chosen scope applies at once, while router.replace is
  // in flight. It only holds while the URL is still the one it was chosen from,
  // so the URL wins as soon as it moves (to the target, or via back/forward).
  const [pending, setPending] = useState<{ from: string | null; to: string } | null>(null);
  const rawScope = pending && pending.from === urlScope ? pending.to : urlScope;
  const fromUrl = useMemo(() => parseScope(rawScope), [rawScope]);

  const { scope, invalid } = useMemo(
    () => (query.data ? resolveScope(fromUrl, portfolios) : { scope: fromUrl ?? OVERVIEW, invalid: false }),
    [query.data, portfolios, fromUrl],
  );

  const setScope = useCallback(
    (next: PortfolioScope) => {
      // Read the URL as it is now, not as it was when this callback was created:
      // a toast's "Deshacer" runs a setScope captured before the delete moved it.
      const params = new URLSearchParams(window.location.search);
      setPending({ from: params.get(SCOPE_PARAM), to: serializeScope(next) });
      params.set(SCOPE_PARAM, serializeScope(next));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router],
  );

  // CU-11: a link to a portfolio that is gone (or not yours) lands on Overview, once.
  const notified = useRef<string | null>(null);
  useEffect(() => {
    if (!invalid || !fromUrl || fromUrl === OVERVIEW) return;
    if (notified.current === fromUrl.portfolioId) return;
    notified.current = fromUrl.portfolioId;
    if (onInvalidScope?.(fromUrl.portfolioId) === true) return;
    setScope(OVERVIEW);
  }, [invalid, fromUrl, onInvalidScope, setScope]);

  const value = useMemo<ActivePortfolioValue>(
    () => ({
      scope,
      portfolio: scope === OVERVIEW ? null : portfolios.find((p) => p.id === scope.portfolioId) ?? null,
      portfolios,
      status: query.isPending ? "loading" : query.isError ? "error" : "ready",
      ready: fromUrl !== null || !query.isPending,
      refetch: () => void query.refetch(),
      setScope,
    }),
    [scope, portfolios, query, setScope, fromUrl],
  );

  return <ActivePortfolioContext.Provider value={value}>{children}</ActivePortfolioContext.Provider>;
}

/** The active context, or null on a page that does not mount the workspace manager. */
export function useOptionalActivePortfolio() {
  return useContext(ActivePortfolioContext);
}

export function useActivePortfolio() {
  const value = useContext(ActivePortfolioContext);
  if (!value) throw new Error("useActivePortfolio must be used inside <ActivePortfolioProvider>");
  return value;
}
