"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTerms } from "@/features/terminology";
import { PortfolioHoldingsOverview } from "@/components/portfolio/portfolio-holdings-overview";
import { TransactionsTable } from "@/components/transactions/transactions-table";
import { DividendsPanel } from "@/components/portfolio/dividends-panel";
import { readAssetLogoRegistry, resolveAssetName, type AssetLogoRegistry } from "@/features/assets/lib/asset-logo-registry";
import { prefetchAssetLogos } from "@/features/assets/lib/logo-prefetcher";
import { useAssetLogos } from "@/features/assets/hooks/use-asset-logos";
import { startHoldingDetailTrace } from "@/features/portfolio/lib/holding-detail-performance";
import { withScope } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioEntry } from "@/features/portfolio/types/portfolio.types";
import { formatQuantity } from "@/lib/utils/format";
import { formatDisplayMoney, formatSignedDisplayMoney, resolveDisplayCurrency } from "@/lib/utils/currency";
import { AssetAvatar } from "@/components/shared/AssetAvatar";
import { positionKey } from "@/features/portfolio/lib/position-key";

export type WorkspaceTab = "assets" | "dividends" | "history";

export function PortfolioSummary({
  portfolioId,
  entries,
  baseCurrency,
}: {
  portfolioId: string;
  entries: PortfolioEntry[];
  /** Active display currency, used when the portfolio is empty (no envelope). */
  baseCurrency?: string;
}) {
  return (
    <section className="space-y-5 max-sm:space-y-0">
      <PortfolioHoldingsOverview baseCurrency={baseCurrency} collapsibleOnMobile entries={entries} portfolioId={portfolioId} />
    </section>
  );
}

export function PortfolioTable({
  entries,
  onAddTransaction,
  activeTab = "assets",
  onTabChange = () => {},
  assetType,
  onHistoryChanged,
  baseCurrency,
}: {
  entries: PortfolioEntry[];
  onAddTransaction: () => void;
  activeTab?: WorkspaceTab;
  onTabChange?: (tab: WorkspaceTab) => void;
  assetType?: string;
  onHistoryChanged?: () => void | Promise<void>;
  /** Active display currency, used when the portfolio is empty (no envelope). */
  baseCurrency?: string;
}) {
  const router = useRouter();
  const t = useTranslations("portfolio");
  // ADR-0051: each figure is named by the concept it really is (FT-03). The
  // entries' sums are open-position cost and unrealized gain, not "invested"
  // or "return".
  const terms = useTerms("portfolio");
  const [search, setSearch] = useState("");
  const [logoRegistry, setLogoRegistry] = useState<AssetLogoRegistry>({});

  useEffect(() => {
    setLogoRegistry(readAssetLogoRegistry());

    if (!entries.length) return;
    void prefetchAssetLogos(
      entries.map((e) => ({ symbol: e.assetSymbol, assetType: e.assetType })),
    ).then((updated) => setLogoRegistry(updated));
  }, [entries]);

  // Shared self-healing logo resolver: registry + live CoinGecko fallback, so
  // assets the backend catalog does not know still render an icon (no manual
  // catalog edits required).
  const assetRefs = useMemo(
    () => entries.map((e) => ({ symbol: e.assetSymbol, assetType: e.assetType })),
    [entries],
  );
  const resolveLogo = useAssetLogos(assetRefs);

  useEffect(() => {
    const handleRefresh = () => {
      void onHistoryChanged?.();
    };

    window.addEventListener("portfolio:refresh", handleRefresh);
    return () => {
      window.removeEventListener("portfolio:refresh", handleRefresh);
    };
  }, [onHistoryChanged]);

  // ADR-0010: entries arrive already converted into the backend display currency.
  // When the portfolio is empty there is no envelope, so fall back to the active
  // base currency instead of a hardcoded USD.
  const displayCurrency = resolveDisplayCurrency(entries[0]?.presentation, baseCurrency);

  const visibleEntries = useMemo(() => {
    return [...entries]
      .filter((entry) => {
        const haystack = `${entry.assetSymbol} ${resolveAssetName(entry.assetSymbol, entry.assetType, logoRegistry)} ${entry.assetType}`.toLowerCase();
        return haystack.includes(search.toLowerCase());
      })
      .sort((left, right) => Number(right.currentValue) - Number(left.currentValue));
  }, [entries, search, logoRegistry]);

  const totalInvested = useMemo(() => entries.reduce((acc, entry) => acc + Number(entry.totalInvested), 0), [entries]);
  const totalProfitLoss = useMemo(() => entries.reduce((acc, entry) => acc + Number(entry.totalProfitLoss), 0), [entries]);

  function openHoldingDetail(symbol: string) {
    startHoldingDetailTrace(symbol);
    // ADR-0052: the holding opens inside the active portfolio, so the panel keeps it selected.
    router.push(withScope(`/portfolio/${symbol}`, window.location.search));
  }

  // A brand-new portfolio has nothing to tab through, search or filter: the
  // tabs, the search box and the summary pills only add clutter around an empty
  // list, so collapse the whole workspace to the single guided empty state.
  const isEmpty = entries.length === 0;

  const emptyState = (
    <div className="rounded-[1.35rem] bg-[#0d0f13] px-6 py-16 text-center shadow-[0_20px_42px_rgba(0,0,0,0.18)]">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#12151a] shadow-[0_18px_34px_rgba(0,0,0,0.16)]">
        <EmptyPortfolioIcon className="h-9 w-9 text-[#7f8aa3]" />
      </div>
      <h2 className="mt-6 text-[1.65rem] font-semibold tracking-[-0.04em] text-white">{t("empty.title")}</h2>
      <p className="mx-auto mt-3 max-w-[36rem] text-[0.94rem] leading-7 text-[#7f8aa3]">
        {t("empty.body")}
      </p>
      <button
        className="mt-7 rounded-[1rem] bg-[#0e7a4f] px-5 py-3 text-[0.9rem] font-semibold text-white shadow-[0_16px_34px_rgba(14,122,79,0.25)] transition hover:bg-[#11945f]"
        onClick={onAddTransaction}
        type="button"
      >
        {t("empty.cta")}
      </button>
    </div>
  );

  if (isEmpty) {
    return (
      <section className="overflow-hidden rounded-[1.65rem] bg-[#111317] shadow-[0_30px_84px_rgba(0,0,0,0.32)] max-sm:rounded-none max-sm:bg-[#0F1116] max-sm:shadow-none" data-testid="portfolio-empty">
        <div className="px-6 py-6 max-sm:px-3 max-sm:py-2">{emptyState}</div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-[1.65rem] bg-[#111317] shadow-[0_30px_84px_rgba(0,0,0,0.32)] max-sm:rounded-none max-sm:bg-[#0F1116] max-sm:shadow-none">
      <div className={activeTab === "history" ? "px-6 pb-0 pt-5 max-sm:px-3 max-sm:pt-3" : "px-6 py-5 max-sm:px-3 max-sm:py-3"}>
          <div className={`flex items-center justify-between border-b border-zinc-800/60 bg-[#121214] px-6 max-sm:border-[#262D3D] max-sm:bg-[#0F1116] max-sm:px-0 max-sm:pb-2 ${activeTab === "history" ? "pb-0" : ""}`}>
            <div className="flex items-center gap-6 max-sm:gap-4">
            <TabButton active={activeTab === "assets"} label={t("tabs.assets")} onClick={() => onTabChange("assets")} />
            <TabButton active={activeTab === "dividends"} label={t("tabs.dividends")} onClick={() => onTabChange("dividends")} />
            <TabButton active={activeTab === "history"} label={t("tabs.history")} onClick={() => onTabChange("history")} />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {activeTab === "assets" ? (
              <label className="group relative max-sm:hidden">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f7b90] transition-colors group-focus-within:text-[#17c784]" />
                <input
                  className="w-full rounded-[0.95rem] bg-[#0f1217] py-3 pl-10 pr-4 text-[0.9rem] text-white shadow-[0_16px_34px_rgba(0,0,0,0.18)] outline-none transition placeholder:text-[#6f7b90] focus:bg-[#13161b] focus:shadow-[0_18px_38px_rgba(0,0,0,0.24),0_0_0_6px_rgba(23,199,132,0.05)] sm:w-[18rem]"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("searchPlaceholder")}
                  value={search}
                />
              </label>
            ) : null}

            {activeTab !== "dividends" ? (
              <div className="flex items-center gap-3 rounded-[0.95rem] bg-[#0f1217] px-4 py-3 text-[0.84rem] shadow-[0_16px_34px_rgba(0,0,0,0.16)] max-sm:hidden">
                <span className="text-[#7f8aa3]">{activeTab === "assets" ? t("tabs.assets") : (terms.label("fin.pnl.unrealized") ?? "—")}</span>
                <span className="font-semibold text-white">
                  {activeTab === "assets" ? visibleEntries.length : formatSignedDisplayMoney(totalProfitLoss, displayCurrency)}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {activeTab === "assets" ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[0.82rem] text-[#7f8aa3] max-sm:hidden">
            <span data-testid="portfolio-open-cost-pill" className="rounded-full bg-[#0f1217] px-3 py-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.14)]">
              {terms.short("fin.costBasis.open") ?? "—"}: <strong className="ml-1 text-white">{formatDisplayMoney(totalInvested, displayCurrency)}</strong>
            </span>
            <span data-testid="portfolio-unrealized-pill" className="rounded-full bg-[#0f1217] px-3 py-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.14)]">
              {terms.label("fin.pnl.unrealized") ?? "—"}: <strong className={totalProfitLoss >= 0 ? "ml-1 text-[#17c784]" : "ml-1 text-[#ff6b6b]"}>{formatSignedDisplayMoney(totalProfitLoss, displayCurrency)}</strong>
            </span>
          </div>
        ) : null}
      </div>

      <div className={activeTab === "history" ? "px-6 pb-6 pt-0 max-sm:px-3 max-sm:pb-3" : "px-6 py-6 max-sm:px-3 max-sm:py-2"}>
        {activeTab === "history" ? (
          <TransactionsTable assetType={assetType} onDeleted={onHistoryChanged} />
        ) : activeTab === "dividends" ? (
          <DividendsPanel entries={entries} displayCurrency={displayCurrency} />
        ) : visibleEntries.length ? (
          <div data-testid="portfolio-assets">
          <div className="space-y-2 sm:hidden">
            {visibleEntries.map((entry) => {
              const profitLoss = Number(entry.totalProfitLoss);
              const totalInvestedEntry = Number(entry.totalInvested);
              const changePercent = totalInvestedEntry > 0 ? (profitLoss / totalInvestedEntry) * 100 : 0;

              return (
                <button
                  className="flex h-14 w-full items-center justify-between gap-3 rounded-[0.75rem] px-3 py-2 text-left active:bg-[#151922]"
                  key={positionKey(entry)}
                  onClick={() => openHoldingDetail(entry.assetSymbol)}
                  type="button"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <AssetAvatar assetType={entry.assetType} logoUrl={resolveLogo(entry.assetSymbol, entry.assetType)} symbol={entry.assetSymbol} size="lg" />
                    <div className="min-w-0">
                      <p className="max-w-[7.5rem] truncate text-[0.875rem] font-medium leading-[1.35] text-white">{entry.assetSymbol}</p>
                      <p className="mt-0.5 max-w-[7.5rem] truncate text-[0.75rem] font-normal leading-[1.4] text-[#7D8596]">{resolveAssetName(entry.assetSymbol, entry.assetType, logoRegistry)}</p>
                    </div>
                  </div>
                  <div className="min-w-[7.5rem] text-right">
                    <p className="truncate text-[0.9375rem] font-semibold leading-[1.25] text-white">{formatDisplayMoney(entry.currentValue, displayCurrency)}</p>
                    <p className={`mt-0.5 text-[0.75rem] font-medium leading-[1.35] ${changePercent >= 0 ? "text-[#16C784]" : "text-[#EA3943]"}`}>
                      {changePercent >= 0 ? "+" : "-"}{Math.abs(changePercent).toFixed(2)}%
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[880px] border-collapse">
              <thead>
                <tr className="text-left text-[0.72rem] font-medium uppercase tracking-[0.18em] text-[#71819b] [box-shadow:inset_0_-1px_0_#13161c]">
                  <th className="pb-4 pr-4">{t("table.asset")}</th>
                  <th className="px-4 pb-4 text-right">{t("table.balance")}</th>
                  <th className="px-4 pb-4 text-right">{t("table.currentPrice")}</th>
                  <th className="px-4 pb-4 text-right">{t("table.value")}</th>
                  <th className="pb-4 pl-4 text-right">{t("table.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map((entry) => {
                  const quantity = Number(entry.totalQuantity);
                  const currentValue = Number(entry.currentValue);
                  const currentPrice = quantity > 0 ? currentValue / quantity : Number(entry.averagePricePerUnit);
                  const profitLoss = Number(entry.totalProfitLoss);
                  const totalInvestedEntry = Number(entry.totalInvested);
                  const changePercent = totalInvestedEntry > 0 ? (profitLoss / totalInvestedEntry) * 100 : 0;

                  return (
                    <tr className="group transition hover:bg-white/[0.02] [box-shadow:inset_0_-1px_0_#13161c]" key={positionKey(entry)}>
                      <td className="py-3.5 pr-4">
                        <button className="flex w-full items-center gap-4 text-left" onClick={() => openHoldingDetail(entry.assetSymbol)} type="button">
                          <AssetAvatar assetType={entry.assetType} logoUrl={resolveLogo(entry.assetSymbol, entry.assetType)} symbol={entry.assetSymbol} size="lg" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-[1rem] font-semibold text-white">{resolveAssetName(entry.assetSymbol, entry.assetType, logoRegistry)}</p>
                              {entry.assetType !== "CRYPTO" ? (
                                <span className="rounded-full bg-[#15181e] px-2 py-0.5 text-[0.64rem] font-semibold uppercase tracking-[0.16em] text-[#8ea1bb] shadow-[0_10px_24px_rgba(0,0,0,0.16)]">
                                  {entry.assetType}
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 text-[0.8rem] font-medium uppercase tracking-[0.12em] text-[#7f8aa3]">{entry.assetSymbol}</p>
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <p className="text-[1rem] font-semibold text-white">{formatQuantity(entry.totalQuantity)}</p>
                        <p className="mt-1 text-[0.8rem] font-medium uppercase tracking-[0.12em] text-[#7f8aa3]">{entry.assetSymbol}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <p className="text-[1rem] font-semibold text-white">{formatDisplayMoney(currentPrice, displayCurrency)}</p>
                        <TrendBadge value={changePercent} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <p className="text-[1.02rem] font-semibold text-white">{formatDisplayMoney(entry.currentValue, displayCurrency)}</p>
                        <p className="mt-1 text-[0.82rem] font-medium text-[#7f8aa3]">{t("table.costBase", { value: formatDisplayMoney(entry.totalInvested, displayCurrency) })}</p>
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          className="inline-flex items-center gap-2 rounded-[0.95rem] bg-[#0f1217] px-3 py-2 text-[0.84rem] font-semibold text-white shadow-[0_14px_30px_rgba(0,0,0,0.16)] transition hover:bg-[#14191d] hover:text-[#49e3a5]"
                          onClick={() => openHoldingDetail(entry.assetSymbol)}
                          type="button"
                        >
                          {t("table.open")}
                          <ArrowUpRightIcon className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        ) : (
          emptyState
        )}
      </div>
    </section>
  );
}

export function PortfolioDetailCard({ entry }: { entry: PortfolioEntry }) {
  const t = useTranslations("portfolio.detail");
  // ADR-0051: entry.totalInvested is the open position's cost (fin.costBasis.open).
  const terms = useTerms("portfolio");
  const [logoRegistry, setLogoRegistry] = useState<AssetLogoRegistry>({});
  const pnl = Number(entry.totalProfitLoss);
  const quantity = Number(entry.totalQuantity);
  const currentValue = Number(entry.currentValue);
  const currentPrice = quantity > 0 ? currentValue / quantity : Number(entry.averagePricePerUnit);
  const displayCurrency = resolveDisplayCurrency(entry.presentation);

  useEffect(() => {
    setLogoRegistry(readAssetLogoRegistry());
  }, []);

  const assetRefs = useMemo(
    () => [{ symbol: entry.assetSymbol, assetType: entry.assetType }],
    [entry.assetSymbol, entry.assetType],
  );
  const resolveLogo = useAssetLogos(assetRefs);

  return (
    <section className="overflow-hidden rounded-[1.65rem] bg-[#111317] p-6 shadow-[0_30px_84px_rgba(0,0,0,0.32)]">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p className="text-[0.72rem] font-medium uppercase tracking-[0.24em] text-[#17c784]">{t("eyebrow")}</p>
          <div className="mt-4 flex items-center gap-4">
            <AssetAvatar assetType={entry.assetType} logoUrl={resolveLogo(entry.assetSymbol, entry.assetType)} symbol={entry.assetSymbol} size="lg" />
            <div>
              <h1 className="text-[2rem] font-semibold tracking-[-0.05em] text-white">{resolveAssetName(entry.assetSymbol, entry.assetType, logoRegistry)}</h1>
              <p className="mt-1 text-[0.88rem] uppercase tracking-[0.18em] text-[#7f8aa3]">
                {entry.assetSymbol} / {entry.assetType}
              </p>
            </div>
          </div>
        </div>

        <span className={`rounded-[1rem] px-4 py-3 text-[0.92rem] font-semibold ${pnl >= 0 ? "bg-[#0f2f24] text-[#20d48d]" : "bg-[#30191d] text-[#ff6b6b]"}`}>
          {formatSignedDisplayMoney(entry.totalProfitLoss, displayCurrency)}
        </span>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label={t("currentValue")} value={formatDisplayMoney(entry.currentValue, displayCurrency)} />
        <MetricCard label={terms.short("fin.costBasis.open") ?? "—"} value={formatDisplayMoney(entry.totalInvested, displayCurrency)} />
        <MetricCard label={t("totalQuantity")} value={formatQuantity(entry.totalQuantity)} />
        <MetricCard label={t("currentPrice")} value={formatDisplayMoney(currentPrice, displayCurrency)} />
      </div>
    </section>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.1rem] bg-[#0d0f13] p-4 shadow-[0_18px_36px_rgba(0,0,0,0.16)]">
      <p className="text-[0.72rem] font-medium uppercase tracking-[0.18em] text-[#71819b]">{label}</p>
      <p className="mt-3 text-[1.08rem] font-semibold text-white">{value}</p>
    </div>
  );
}

function TabButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      className={`relative pb-3 text-[0.96rem] font-semibold transition max-sm:pb-2 max-sm:text-[1.125rem] max-sm:font-medium ${active ? "text-white" : "text-[#7D8596] hover:text-white"}`}
      onClick={onClick}
      type="button"
    >
      {label}
      <span className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full transition ${active ? "bg-white" : "bg-transparent"}`} />
    </button>
  );
}


function SearchIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24">
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 16L21 21" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
    </svg>
  );
}

function TrendBadge({ value }: { value: number }) {
  const positive = value >= 0;
  const color = positive ? "#17c784" : "#ff4d67";

  return (
    <span className="mt-1 inline-flex items-center justify-end gap-1 text-[0.82rem] font-semibold" style={{ color }}>
      {positive ? <TrendArrowUpIcon className="h-3 w-3" /> : <TrendArrowDownIcon className="h-3 w-3" />}
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

function TrendArrowUpIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 12 12">
      <path d="M6 2 10.5 8.5H1.5L6 2Z" />
    </svg>
  );
}

function TrendArrowDownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 12 12">
      <path d="M6 10 1.5 3.5h9L6 10Z" />
    </svg>
  );
}

function ArrowUpRightIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24">
      <path d="M7 17 17 7M17 7H9.5M17 7v7.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}

function EmptyPortfolioIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24">
      <rect height="12" rx="2.5" stroke="currentColor" strokeWidth="1.7" width="15" x="4.5" y="7" />
      <path d="M8 7V5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5V7" stroke="currentColor" strokeWidth="1.7" />
      <path d="M15.5 13h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2" />
    </svg>
  );
}
