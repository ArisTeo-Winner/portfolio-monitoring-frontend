"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQueries } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getDividendGrowth } from "@/features/market/api/get-dividend-growth";
import type { DividendGrowthResponse } from "@/features/market/types/dividend-growth.types";
import type { PortfolioEntry } from "@/features/portfolio/types/portfolio.types";
import { positionKey } from "@/features/portfolio/lib/position-key";
import { getAssetLogoFromRegistry, readAssetLogoRegistry, resolveAssetName } from "@/features/assets/lib/asset-logo-registry";
import { AssetAvatar } from "@/components/shared/AssetAvatar";
import { resolveDividendYield, groupIncomeByCurrency } from "@/features/portfolio/lib/dividends-currency";
import {
  dividendStatusBadge,
  formatDividendDate,
  frequencyKey,
  pickSoonestDividend,
  resolveDividendStatus,
  type DisplayDividendStatus,
} from "@/features/portfolio/lib/dividends-eligibility";
import type { NextDividend } from "@/features/market/types/dividend-growth.types";
import { MyDividendsTable } from "@/components/portfolio/my-dividends-table";

type ViewMode = "zen" | "detail";

type Row = {
  entry: PortfolioEntry;
  name: string;
  logoUrl: string | null;
  shares: number;
  annualIncome: number; // DPS of the latest year × shares, in the dividend's native currency
  currency: string; // native currency of the dividend (NOT the presentation currency)
  cagr5y: number | null; // fraction
  dividendYield: number | null; // fraction; ADR-0031 backend yieldPct when available (cross-currency safe), else local same-currency calc. null = N/D
  pays: boolean;
  status: DisplayDividendStatus; // pays | none | verifying (ADR-0025 F4)
  nextDividend: NextDividend | null; // upcoming payment, or null
};

const bold = (chunks: ReactNode) => <b className="font-semibold text-white">{chunks}</b>;
const boldTabular = (chunks: ReactNode) => <b className="font-semibold tabular-nums text-white">{chunks}</b>;
const boldPositive = (chunks: ReactNode) => <b className="font-semibold text-[#1fd38b]">{chunks}</b>;

function todayISO(): string {
  return new Date().toLocaleDateString("en-CA"); // yyyy-MM-dd in local time
}

// ADR-0014 Dividends tab — "Ingresos". Zen mode answers "how much do I get and
// when"; Detallado reveals the analyst columns. Income/growth come from the public
// dividend-growth endpoint (DPS is in the dividend's NATIVE currency, labeled as
// such). "Próximo pago" and yield-in-your-currency need a backend dividend
// calendar + presentation-currency aggregate, so they render as "Pendiente".
export function DividendsPanel({
  entries,
  displayCurrency,
}: {
  entries: PortfolioEntry[];
  displayCurrency: string;
}) {
  const t = useTranslations("dividends");
  const [mode, setMode] = useState<ViewMode>("zen");

  const results = useQueries({
    queries: entries.map((entry) => ({
      queryKey: ["dividend-growth", entry.assetSymbol],
      queryFn: ({ signal }: { signal: AbortSignal }) => getDividendGrowth(entry.assetSymbol, signal),
      staleTime: 60 * 60 * 1000,
      refetchOnWindowFocus: false,
    })),
  });

  const loading = results.some((r) => r.isLoading);
  const [registry] = useState(() => readAssetLogoRegistry());

  const rows = useMemo<Row[]>(() => {
    return entries.map((entry, index) => {
      const data = results[index]?.data as DividendGrowthResponse | undefined;
      const years = [...(data?.annualDividends ?? [])].sort((a, b) => a.year - b.year);
      const latestDps = years.at(-1)?.totalDps ?? 0;
      const shares = Number(entry.totalQuantity) || 0;
      const annualIncome = latestDps * shares;
      const currency = data?.currency ?? "USD";
      const status = resolveDividendStatus(data?.eligibilityStatus, annualIncome);
      // ADR-0031: prefer the backend's cross-currency-safe yieldPct when present,
      // else fall back to the local same-currency computation (see helper doc).
      const dividendYield = resolveDividendYield(
        data?.yieldPct,
        annualIncome,
        Number(entry.currentValue) || 0,
        currency,
        displayCurrency,
      );
      return {
        entry,
        name: resolveAssetName(entry.assetSymbol, entry.assetType, registry),
        logoUrl: getAssetLogoFromRegistry(registry, entry.assetSymbol, entry.assetType) ?? null,
        shares,
        annualIncome,
        currency,
        cagr5y: data?.cagr5y ?? null,
        dividendYield,
        pays: status === "pays",
        status,
        nextDividend: data?.nextDividend ?? null,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- results identity changes each render; gate on the stable loading flag + entries instead.
  }, [entries, loading, registry, displayCurrency]);

  const payers = rows.filter((r) => r.status === "pays").sort((a, b) => b.annualIncome - a.annualIncome);
  const verifying = rows.filter((r) => r.status === "verifying");
  const nonPayers = rows.filter((r) => r.status === "none");

  // Group the annual income by native currency (never sum across currencies).
  const totalsByCurrency = useMemo(() => {
    const map = new Map<string, number>();
    payers.forEach((r) => map.set(r.currency, (map.get(r.currency) ?? 0) + r.annualIncome));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [payers]);

  const primaryTotal = totalsByCurrency[0] ?? null;
  const maxIncome = payers.reduce((m, r) => Math.max(m, r.annualIncome), 0);

  if (loading) {
    return <p className="px-2 py-10 text-center text-[0.9rem] text-[#7f8aa3]">{t("loading")}</p>;
  }

  if (!payers.length && !nonPayers.length && !verifying.length) {
    return <p className="px-2 py-10 text-center text-[0.9rem] text-[#7f8aa3]">{t("empty")}</p>;
  }

  return (
    <div data-testid="portfolio-dividends">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[0.86rem] text-[#7f8aa3]">
          {mode === "zen" ? t("zenIntro") : t("detailIntro")}
        </p>
        <div className="inline-flex shrink-0 rounded-[0.8rem] border border-[#1b2028] bg-[#0f1217] p-0.5">
          <ModeTab active={mode === "zen"} label={t("modeZen")} onClick={() => setMode("zen")} />
          <ModeTab active={mode === "detail"} label={t("modeDetail")} onClick={() => setMode("detail")} />
        </div>
      </div>

      {mode === "zen" ? (
        <ZenView
          nonPayers={nonPayers}
          payers={payers}
          verifying={verifying}
          primaryTotal={primaryTotal}
          maxIncome={maxIncome}
        />
      ) : (
        <DetailView rows={rows} />
      )}

      <div className="mt-6 border-t border-[#161b22] pt-6">
        <MyDividendsTable />
      </div>
    </div>
  );
}

function ZenView({
  payers,
  nonPayers,
  verifying,
  primaryTotal,
  maxIncome,
}: {
  payers: Row[];
  nonPayers: Row[];
  verifying: Row[];
  primaryTotal: [string, number] | null;
  maxIncome: number;
}) {
  const t = useTranslations("dividends");
  const locale = useLocale();
  // Soonest upcoming payment across paying holdings (ADR-0025 F4-B).
  const soonest = useMemo(() => pickSoonestDividend(payers, todayISO()), [payers]);
  const nextFrequency = soonest ? frequencyKey(soonest.nextDividend.frequency) : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-[1.4fr_1fr]">
        <article className="rounded-[1.3rem] border border-[#232c3a] bg-[linear-gradient(165deg,rgba(31,211,139,0.10),#111317_55%)] p-5">
          <p className="text-[0.72rem] font-medium uppercase tracking-[0.16em] text-[#71819b]">{t("annualIncome")}</p>
          {primaryTotal ? (
            <>
              <p className="mt-2 text-[2rem] font-semibold tracking-[-0.03em] tabular-nums text-white md:text-[2.4rem]">
                {money(primaryTotal[1])} <span className="text-[0.44em] font-semibold text-[#7f8aa3]">{t("perYear", { currency: primaryTotal[0] })}</span>
              </p>
              <p className="mt-2 text-[0.86rem] text-[#7f8aa3]">
                {t.rich("perMonth", { amount: money(primaryTotal[1] / 12), b: boldTabular })}
              </p>
            </>
          ) : (
            <p className="mt-3 text-[0.95rem] text-[#7f8aa3]">{t("noPayers")}</p>
          )}
        </article>

        <article
          data-testid="dividends-next-payment"
          className="relative overflow-hidden rounded-[1.3rem] border border-[#232c3a] bg-[#111317] p-5"
        >
          <span className="absolute inset-y-0 left-0 w-1 bg-[#f0b45a]" aria-hidden="true" />
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[#f0b45a]">{t("nextPayment")}</p>
          {soonest ? (
            <>
              <p className="mt-2 text-[1.6rem] font-semibold tracking-[-0.02em] tabular-nums text-white">
                {money(soonest.nextDividend.amountPerShare)}{" "}
                <span className="text-[0.42em] font-semibold text-[#7f8aa3]">{t("perShare", { currency: soonest.nextDividend.currency })}</span>
              </p>
              <p className="mt-2 text-[0.86rem] text-[#9daccc]">
                {soonest.nextDividend.paymentDate
                  ? t.rich("payerWithDate", {
                      name: soonest.item.name,
                      date: formatDividendDate(soonest.nextDividend.paymentDate, locale) ?? "",
                      b: bold,
                    })
                  : t.rich("payerOnly", { name: soonest.item.name, b: bold })}
                {nextFrequency ? t("frequencySuffix", { frequency: t(`frequency.${nextFrequency}`) }) : null}
              </p>
              {soonest.nextDividend.exDividendDate ? (
                <span className="mt-3 inline-flex w-max items-center gap-2 rounded-full border border-[#2a2f3a] bg-[#0f1217] px-3 py-1 text-[0.72rem] text-[#7f8aa3]">
                  {t("exDividendOn", { date: formatDividendDate(soonest.nextDividend.exDividendDate, locale) ?? "" })}
                </span>
              ) : null}
            </>
          ) : (
            <>
              <p className="mt-3 text-[0.95rem] text-[#9daccc]">{t("noUpcoming")}</p>
              <span className="mt-3 inline-flex w-max items-center gap-2 rounded-full border border-[#2a2f3a] bg-[#0f1217] px-3 py-1 text-[0.74rem] text-[#7f8aa3]">
                {t("notifyLater")}
              </span>
            </>
          )}
        </article>
      </div>

      <CurrencyDiversification payers={payers} />

      {payers.length ? (
        <div>
          <p className="mb-3 px-1 text-[0.72rem] font-medium uppercase tracking-[0.1em] text-[#71819b]">{t("whoPays")}</p>
          <div className="space-y-2">
            {payers.map((r) => (
              <PayerRow key={positionKey(r.entry)} row={r} maxIncome={maxIncome} />
            ))}
          </div>
        </div>
      ) : null}

      {verifying.length ? (
        <div data-testid="dividends-verifying">
          <p className="mb-2 px-1 text-[0.72rem] font-medium uppercase tracking-[0.1em] text-[#f0b45a]">{t("verifying")}</p>
          <div className="flex flex-wrap gap-2">
            {verifying.map((r) => (
              <span
                key={positionKey(r.entry)}
                className="inline-flex items-center gap-2 rounded-full border border-[#3a3220] bg-[#1a160e] px-3 py-1.5 text-[0.78rem] text-[#f0b45a]"
              >
                <AssetAvatar assetType={r.entry.assetType} dark symbol={r.entry.assetSymbol} logoUrl={r.logoUrl} />
                {r.entry.assetSymbol}
              </span>
            ))}
          </div>
          <p className="mt-2 px-1 text-[0.68rem] text-[#5f6d82]">{t("verifyingHint")}</p>
        </div>
      ) : null}

      {nonPayers.length ? (
        <div>
          <p className="mb-2 px-1 text-[0.72rem] font-medium uppercase tracking-[0.1em] text-[#5f6d82]">{t("nonPayers")}</p>
          <div className="flex flex-wrap gap-2">
            {nonPayers.map((r) => (
              <span key={positionKey(r.entry)} className="inline-flex items-center gap-2 rounded-full border border-[#1b2028] bg-[#0f1217] px-3 py-1.5 text-[0.78rem] text-[#7f8aa3]">
                <AssetAvatar assetType={r.entry.assetType} dark symbol={r.entry.assetSymbol} logoUrl={r.logoUrl} />
                {r.entry.assetSymbol}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatusBadge({ status }: { status: DisplayDividendStatus }) {
  const t = useTranslations("dividends");
  const badge = dividendStatusBadge(status);
  const tone =
    badge.tone === "positive"
      ? "border-[#1d3a2b] bg-[#0e1a14] text-[#1fd38b]"
      : badge.tone === "pending"
        ? "border-[#3a3220] bg-[#1a160e] text-[#f0b45a]"
        : "border-[#1b2028] bg-[#0f1217] text-[#7f8aa3]";
  return (
    <span
      data-testid="dividend-status-badge"
      data-status={status}
      className={`inline-flex w-max items-center rounded-full border px-2 py-0.5 text-[0.62rem] font-medium ${tone}`}
    >
      {t(`status.${status}`)}
    </span>
  );
}

function PayerRow({ row, maxIncome }: { row: Row; maxIncome: number }) {
  const t = useTranslations("dividends");
  const { entry, name, logoUrl, annualIncome, currency, cagr5y, shares } = row;
  const width = maxIncome > 0 ? Math.max(6, Math.round((annualIncome / maxIncome) * 100)) : 0;
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-4 rounded-[0.95rem] border border-[#1b2028] bg-[#0f1217] px-4 py-3 transition hover:border-[#2a313b]">
      <AssetAvatar assetType={entry.assetType} dark symbol={entry.assetSymbol} logoUrl={logoUrl} />
      <div className="min-w-0">
        <p className="truncate text-[0.92rem] font-semibold text-white">
          {name} <span className="text-[0.78rem] font-medium text-[#5f6d82]">· {entry.assetSymbol}</span>
        </p>
        <p className="mt-0.5 text-[0.8rem] text-[#7f8aa3]">
          {t.rich("payerIncome", {
            amount: money(annualIncome),
            currency,
            shares: String(shares),
            isOne: shares === 1 ? "yes" : "no",
            b: boldPositive,
          })}
        </p>
        <div className="mt-2 h-[5px] max-w-[260px] overflow-hidden rounded-[3px] bg-[#121a28]">
          <i className="block h-full rounded-[3px] bg-[linear-gradient(90deg,#0f9e67,#1fd38b)]" style={{ width: `${width}%` }} />
        </div>
      </div>
      <div className="text-right">
        {cagr5y != null ? (
          <span className={`text-[0.78rem] font-semibold tabular-nums ${cagr5y >= 0 ? "text-[#1fd38b]" : "text-[#ff6b6b]"}`}>
            {cagr5y >= 0 ? "+" : ""}{(cagr5y * 100).toFixed(1)}%
            <span className="ml-1 block text-[0.64rem] font-medium text-[#5f6d82]">{t("growth5yShort")}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}

// Zen "ingreso por moneda": shows which currencies your passive income arrives
// in. The proportion bar is by NUMBER of paying holdings (unit-free) and amounts
// stay in their own currency — we never sum/convert across currencies here.
function CurrencyDiversification({ payers }: { payers: Row[] }) {
  const t = useTranslations("dividends.byCurrency");
  const groups = useMemo(() => groupIncomeByCurrency(payers), [payers]);
  if (!groups.length) return null;

  const multi = groups.length > 1;
  return (
    <article
      data-testid="dividends-currency-diversification"
      className="rounded-[1.3rem] border border-[#1b2028] bg-[#111317] p-5"
    >
      <p className="text-[0.72rem] font-medium uppercase tracking-[0.16em] text-[#71819b]">{t("title")}</p>
      <p className="mt-2 text-[0.9rem] text-[#9daccc]">
        {multi
          ? t.rich("multi", { count: String(groups.length), b: bold })
          : t.rich("single", { currency: groups[0].currency, b: bold })}
      </p>

      <div className="mt-4 space-y-3">
        {groups.map((g) => {
          const holdings = payers.filter((p) => p.currency === g.currency);
          const pct = Math.round(g.share * 100);
          return (
            <div key={g.currency} className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
              <span className="rounded-[0.6rem] border border-[#2a313b] bg-[#0f1217] px-2.5 py-1 text-[0.78rem] font-semibold text-white">
                {g.currency}
              </span>
              <div className="min-w-0">
                <div className="flex -space-x-2">
                  {holdings.slice(0, 5).map((h) => (
                    <AssetAvatar
                      key={positionKey(h.entry)}
                      assetType={h.entry.assetType}
                      dark
                      logoUrl={h.logoUrl}
                      symbol={h.entry.assetSymbol}
                    />
                  ))}
                  {holdings.length > 5 ? (
                    <span className="flex h-7 items-center rounded-full border border-[#1b2028] bg-[#0f1217] px-2 text-[0.68rem] text-[#7f8aa3]">
                      +{holdings.length - 5}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 h-[5px] max-w-[260px] overflow-hidden rounded-[3px] bg-[#121a28]">
                  <i
                    className="block h-full rounded-[3px] bg-[linear-gradient(90deg,#0f9e67,#1fd38b)]"
                    style={{ width: `${Math.max(6, pct)}%` }}
                  />
                </div>
              </div>
              <div className="text-right">
                <p className="text-[0.9rem] font-semibold tabular-nums text-white">
                  {money(g.total)} <span className="text-[0.62em] font-semibold text-[#7f8aa3]">{g.currency}</span>
                </p>
                <p className="text-[0.68rem] text-[#5f6d82]">
                  {t("count", { count: g.count, pct: String(pct) })}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-[0.68rem] text-[#5f6d82]">
        {t("note")}
      </p>
    </article>
  );
}

function DetailView({ rows }: { rows: Row[] }) {
  const t = useTranslations("dividends");
  const locale = useLocale();
  return (
    <div className="overflow-x-auto rounded-[1rem] border border-[#1b2028]">
      <table data-testid="dividends-detail-table" className="w-full min-w-[800px] border-collapse text-[0.84rem]">
        <thead>
          <tr className="border-b border-[#1b2028] text-[0.66rem] uppercase tracking-[0.08em] text-[#5f6d82]">
            <th className="px-4 py-3 text-left font-semibold">{t("columns.holding")}</th>
            <th className="px-4 py-3 text-right font-semibold">{t("columns.shares")}</th>
            <th className="px-4 py-3 text-right font-semibold">{t("columns.dividendYear")}</th>
            <th className="px-4 py-3 text-right font-semibold">{t("columns.yield")}</th>
            <th className="px-4 py-3 text-right font-semibold">{t("columns.growth5y")}</th>
            <th className="px-4 py-3 text-right font-semibold">{t("columns.nextPayment")}</th>
            <th className="px-4 py-3 text-right font-semibold">{t("columns.exDividend")}</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r) => (
            <tr key={positionKey(r.entry)} className="border-b border-[#14181f] last:border-none hover:bg-[#13161b]">
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <AssetAvatar assetType={r.entry.assetType} dark symbol={r.entry.assetSymbol} logoUrl={r.logoUrl} />
                  <div>
                    <p className="font-semibold text-white">{r.name}</p>
                    <p className="text-[0.7rem] text-[#5f6d82]">{r.entry.assetSymbol}</p>
                    <div className="mt-1">
                      <StatusBadge status={r.status} />
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 text-right text-white">{r.shares}</td>
              <td className="px-4 py-3 text-right">
                {r.pays ? <span className="text-white">{money(r.annualIncome)} {r.currency}</span> : <span className="text-[#5f6d82]">—</span>}
              </td>
              <td className="px-4 py-3 text-right">
                {r.dividendYield != null ? (
                  <span className="text-white">{(r.dividendYield * 100).toFixed(2)}%</span>
                ) : (
                  <span className="text-[#5f6d82]">—</span>
                )}
              </td>
              <td className="px-4 py-3 text-right">
                {r.cagr5y != null ? (
                  <span className={r.cagr5y >= 0 ? "text-[#1fd38b]" : "text-[#ff6b6b]"}>{r.cagr5y >= 0 ? "+" : ""}{(r.cagr5y * 100).toFixed(1)}%</span>
                ) : (
                  <span className="text-[#5f6d82]">—</span>
                )}
              </td>
              <td className="px-4 py-3 text-right">
                {r.nextDividend ? (
                  <span className="text-white">
                    {money(r.nextDividend.amountPerShare)} {r.nextDividend.currency}
                    {r.nextDividend.paymentDate ? (
                      <span className="block text-[0.64rem] font-medium text-[#5f6d82]">{formatDividendDate(r.nextDividend.paymentDate, locale)}</span>
                    ) : null}
                  </span>
                ) : r.status === "verifying" ? (
                  <span className="text-[#f0b45a]">{t("verifying")}</span>
                ) : (
                  <span className="text-[#5f6d82]">—</span>
                )}
              </td>
              <td className="px-4 py-3 text-right">
                {r.nextDividend?.exDividendDate ? (
                  <span className="text-white">{formatDividendDate(r.nextDividend.exDividendDate, locale)}</span>
                ) : (
                  <span className="text-[#5f6d82]">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ModeTab({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      aria-pressed={active}
      className={active
        ? "rounded-[0.6rem] bg-[#1a2028] px-3.5 py-1.5 text-[0.8rem] font-semibold text-white shadow-[inset_0_0_0_1px_#2a313b]"
        : "rounded-[0.6rem] px-3.5 py-1.5 text-[0.8rem] font-semibold text-[#7f8aa3] transition hover:text-white"}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function money(value: number): string {
  return "$" + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
