"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { AddTransactionModal, type InitialTransactionDraft } from "@/components/transactions/add-transaction-modal";
import { useAddTransactionModal } from "@/components/layout/add-transaction-modal-context";
import { useRouter } from "@/i18n/navigation";
import { Modal } from "@/components/ui/modal";
import { ProblemAlert } from "@/components/ui/problem-alert";
import { ApiError } from "@/lib/api/problem-details";
import type { AssetOption } from "@/features/assets/types/asset.types";
import { deleteTransaction, updateTransaction } from "@/features/transactions/api/create-transaction";
import { getTransactionDetails, getUserTransactions } from "@/features/transactions/api/get-transactions";
import { useDataScope } from "@/features/portfolios/context/data-scope";
import type { FrictionBreakdown, TransactionDetailsResponse, TransactionResponse, TransferDirection } from "@/features/transactions/types/transaction.types";
import { buildFeePayload } from "@/features/transactions/utils/totals";
import { formatFeeCurrency, formatQuantity } from "@/lib/utils/format";
import { getAssetDisplayName } from "@/lib/utils/asset";
import { type CurrencyCode } from "@/lib/utils/currency";
import { AssetAvatar } from "@/components/shared/AssetAvatar";
import { FrictionBreakdownCard } from "@/components/transactions/friction-breakdown-card";
import { SplitAdjustmentCard } from "@/components/transactions/split-adjustment-card";
import { useSplitPreview } from "@/features/portfolio/hooks/use-split-preview";
import { executionSortMs, formatTradeDate, tradeDateLabel } from "@/features/transactions/lib/transaction-datetime";
import { inputToLocalExecutionTime, localExecutionTimeToInput } from "@/features/transactions/lib/operation-date";
import { normalizeTransactionMode, normalizeTransactionType } from "@/features/transactions/lib/transaction-type";
import { useAssetLogos } from "@/features/assets/hooks/use-asset-logos";

type TransactionFilter = "ALL" | "BUY" | "SELL" | "TRANSFER" | "DIVIDEND";

type AssetActionSummary = {
  key: string;
  symbol: string;
  name: string;
  assetType: string;
  logoUrl: string | null;
  currency: CurrencyCode | null;
  movementCount: number;
  netQuantity: number;
  grossValue: number;
  lastTransactionAt: string;
  lastNote: string | null;
  transactions: TransactionResponse[];
};

export function TransactionsTable({
  assetType,
  onDeleted,
}: {
  assetType?: string;
  onDeleted?: () => void | Promise<void>;
}) {
  const t = useTranslations("transactions");
  const tType = useTranslations("txType");
  const tc = useTranslations("common");
  const tPage = useTranslations("transactionsPage");
  const router = useRouter();
  const { openAddTransactionModal } = useAddTransactionModal();
  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [draftAsset, setDraftAsset] = useState<AssetOption | null>(null);
  const [draftTransaction, setDraftTransaction] = useState<InitialTransactionDraft | null>(null);
  const [typeFilter, setTypeFilter] = useState<TransactionFilter>("ALL");
  const [assetFilter, setAssetFilter] = useState("ALL");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<TransactionResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Inline transaction detail (View, Finviz-style S0→S1): clicking a row expands
  // its detail in place. Accordion — only one row open at a time.
  const [expandedDetailId, setExpandedDetailId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<TransactionDetailsResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailReqRef = useRef<string | null>(null);
  const [mobileAssetPanel, setMobileAssetPanel] = useState<AssetActionSummary | null>(null);
  const [activeMobileMenuKey, setActiveMobileMenuKey] = useState<string | null>(null);
  // Desktop inline-edit flow (Finviz-style): a per-row kebab menu (S3) opens an
  // inline editor row (S4) that commits via updateTransaction and collapses (S5).
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineTransferType, setInlineTransferType] = useState<TransferDirection | undefined>(undefined);
  // ADR-0007 edit policy: `source` decides which fields the inline editor exposes
  // (MANUAL = full, imported = notes only). Fetched lazily when Edit opens.
  const [inlineSource, setInlineSource] = useState<string | undefined>(undefined);
  // ADR-0005 parity on edit: seed the Comisión/IVA split from the stored
  // FrictionBreakdown so a manual BUY/SELL can be re-edited without flattening it.
  const [inlineBreakdown, setInlineBreakdown] = useState<FrictionBreakdown | null>(null);
  const [inlineEditLoading, setInlineEditLoading] = useState(false);

  // ADR-0052 F3: the active portfolio's transactions on a workspace page.
  const dataScope = useDataScope();
  const requestSeq = useRef(0);
  const fetchTransactions = useCallback(async () => {
    if (!dataScope.ready) return;
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const data = await getUserTransactions({ assetType, scope: dataScope.scope });
      if (seq === requestSeq.current) setTransactions(data);
    } catch (error) {
      console.error("Failed to fetch transactions", error);
      if (seq === requestSeq.current) setTransactions([]);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [assetType, dataScope.ready, dataScope.scope]);

  useEffect(() => {
    const handleRefresh = () => {
      void fetchTransactions();
    };

    handleRefresh();

    window.addEventListener("portfolio:refresh", handleRefresh);
    return () => {
      window.removeEventListener("portfolio:refresh", handleRefresh);
    };
  }, [fetchTransactions]);


  useEffect(() => {
    if (!activeMobileMenuKey) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-mobile-asset-actions='true']")) {
        return;
      }
      setActiveMobileMenuKey(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [activeMobileMenuKey]);

  useEffect(() => {
    if (!openMenuId) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-row-actions='true']")) {
        return;
      }
      setOpenMenuId(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenuId(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuId]);

  const assetOptions = useMemo(() => {
    const unique = new Set<string>();
    transactions.forEach((transaction) => unique.add(transaction.assetSymbol.toUpperCase()));
    return Array.from(unique).sort((left, right) => left.localeCompare(right));
  }, [transactions]);

  // Distinct assets in this list, fed to the shared self-healing logo resolver.
  const assetRefs = useMemo(
    () =>
      Array.from(
        new Map(
          transactions.map((t) => [t.assetSymbol.toUpperCase(), { symbol: t.assetSymbol, assetType: t.assetType }]),
        ).values(),
      ),
    [transactions],
  );
  const resolveLogo = useAssetLogos(assetRefs);

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((transaction) => {
        const matchesType = typeFilter === "ALL" || normalizeTransactionType(transaction.transactionType) === typeFilter;
        const matchesAsset = assetFilter === "ALL" || transaction.assetSymbol.toUpperCase() === assetFilter;
        return matchesType && matchesAsset;
      })
      // ADR-0013: order by executedAtUtc (the only cross-market-comparable instant);
      // falls back to transactionDate for rows without the binomial.
      .sort((left, right) => executionSortMs(right) - executionSortMs(left));
  }, [assetFilter, transactions, typeFilter]);

  const mobileAssetSummaries = useMemo(() => {
    const grouped = new Map<string, AssetActionSummary>();

    filteredTransactions.forEach((transaction) => {
      const assetType = normalizeTransactionAssetType(transaction.assetType);
      const symbol = transaction.assetSymbol.toUpperCase();
      const key = `${assetType}:${symbol}`;
      const normalizedType = normalizeTransactionType(transaction.transactionType);
      const signedQuantity =
        normalizedType === "BUY" ? Number(transaction.quantity) :
        normalizedType === "SELL" ? -Number(transaction.quantity) :
        0;

      if (!grouped.has(key)) {
        grouped.set(key, {
          key,
          symbol,
          name: resolveTransactionName(symbol, transaction.assetName),
          assetType,
          logoUrl: resolveLogo(symbol, assetType, transaction.logoUrl),
          currency: resolveTransactionCurrency(transaction.currency),
          movementCount: 0,
          netQuantity: 0,
          grossValue: 0,
          lastTransactionAt: transaction.transactionDate,
          lastNote: transaction.notes?.trim() || null,
          transactions: [],
        });
      }

      const summary = grouped.get(key)!;
      summary.movementCount += 1;
      summary.netQuantity += signedQuantity;
      summary.grossValue += Math.abs(Number(transaction.totalValue) || 0);
      if (new Date(transaction.transactionDate).getTime() >= new Date(summary.lastTransactionAt).getTime()) {
        summary.lastTransactionAt = transaction.transactionDate;
        summary.lastNote = transaction.notes?.trim() || null;
      }
      summary.transactions.push(transaction);
    });

    return Array.from(grouped.values())
      .map((summary) => ({
        ...summary,
        transactions: [...summary.transactions].sort(
          (left, right) => executionSortMs(right) - executionSortMs(left),
        ),
      }))
      .sort((left, right) => new Date(right.lastTransactionAt).getTime() - new Date(left.lastTransactionAt).getTime());
  }, [filteredTransactions, resolveLogo]);

  function openTransactionEditor(
    transaction: TransactionResponse,
    options?: { transferType?: InitialTransactionDraft["transferType"] },
  ) {
    setDraftAsset({
      assetId: transaction.transactionId || `${transaction.assetSymbol}-${transaction.transactionDate}`,
      symbol: transaction.assetSymbol,
      name: resolveTransactionName(transaction.assetSymbol, transaction.assetName),
      assetType: normalizeTransactionAssetType(transaction.assetType),
      logoUrl: resolveLogo(transaction.assetSymbol, transaction.assetType, transaction.logoUrl),
      supportedForTransactions: true,
      suggestedPrice: transaction.pricePerUnit,
    });

    setDraftTransaction({
      mode: normalizeTransactionMode(transaction.transactionType),
      transferType: options?.transferType,
      quantity: transaction.quantity,
      pricePerUnit: transaction.pricePerUnit,
      fee: transaction.fee,
      notes: transaction.notes ?? "",
      transactionDate: transaction.transactionDate,
      // ADR fecha de operación: carry the plaza wall-clock + zone so the modal
      // preloads/saves the operation date without a browser-zone shift.
      localExecutionTime: transaction.localExecutionTime ?? undefined,
      executionZoneId: transaction.executionZoneId ?? null,
    });

    setEditingId(transaction.transactionId);
    setModalOpen(true);
  }

  function openAssetTransactionForm(assetSummary: AssetActionSummary, mode: InitialTransactionDraft["mode"]) {
    setActiveMobileMenuKey(null);
    setMobileAssetPanel(null);
    setDraftAsset({
      assetId: assetSummary.key,
      symbol: assetSummary.symbol,
      name: assetSummary.name,
      assetType: assetSummary.assetType,
      logoUrl: assetSummary.logoUrl,
      supportedForTransactions: true,
    });
    setDraftTransaction({ mode });
    setEditingId(null);
    setModalOpen(true);
  }

  function openAssetAddForm(assetSummary: AssetActionSummary) {
    setActiveMobileMenuKey(null);
    setMobileAssetPanel(null);
    setDraftAsset({
      assetId: assetSummary.key,
      symbol: assetSummary.symbol,
      name: assetSummary.name,
      assetType: assetSummary.assetType,
      logoUrl: assetSummary.logoUrl,
      supportedForTransactions: true,
    });
    setDraftTransaction(null);
    setEditingId(null);
    setModalOpen(true);
  }

  const handleExportCsv = useCallback(() => {
    const csv = buildTransactionsCsv(filteredTransactions);
    // Prepend a BOM so Excel detects UTF-8 and renders accents correctly.
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [filteredTransactions]);

  async function handleEditTransaction(transaction: TransactionResponse) {
    const transactionMode = normalizeTransactionMode(transaction.transactionType);

    if (!transaction.transactionId || transactionMode !== "TRANSFER") {
      openTransactionEditor(transaction);
      return;
    }

    setEditingId(transaction.transactionId);
    try {
      const details = await getTransactionDetails(transaction.transactionId);
      openTransactionEditor(transaction, {
        transferType: normalizeTransferType(details.transferType),
      });
    } catch (error) {
      console.error("Failed to load transaction details", error);
      openTransactionEditor(transaction);
    }
  }

  function startInlineEdit(transaction: TransactionResponse) {
    setOpenMenuId(null);
    setExpandedDetailId(null);
    setInlineTransferType(undefined);
    setInlineSource(undefined);
    setInlineBreakdown(null);
    setInlineEditId(transaction.transactionId);

    // The list row has neither `source` (ADR-0007 edit policy) nor transferType,
    // so fetch the detail lazily when Edit opens. Financial fields stay locked
    // until this resolves; on failure we default to MANUAL (permissive UI) since
    // the backend still enforces the read-only policy with a 409.
    if (!transaction.transactionId) {
      setInlineSource("MANUAL");
      return;
    }
    const isTransfer = normalizeTransactionMode(transaction.transactionType) === "TRANSFER";
    setInlineEditLoading(true);
    getTransactionDetails(transaction.transactionId)
      .then((details) => {
        setInlineSource(details.source ?? "MANUAL");
        setInlineBreakdown(details.frictionBreakdown ?? null);
        if (isTransfer) setInlineTransferType(normalizeTransferType(details.transferType));
      })
      .catch((error) => {
        console.error("Failed to load transaction edit policy", error);
        setInlineSource("MANUAL");
      })
      .finally(() => setInlineEditLoading(false));
  }

  async function handleInlineSaved() {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("portfolio:refresh"));
    }
    await fetchTransactions();
    await onDeleted?.();
    setInlineEditId(null);
  }

  async function handleDeleteTransaction() {
    if (!transactionToDelete?.transactionId) {
      setDeleteError(t("errors.missingId"));
      return;
    }

    setDeletingId(transactionToDelete.transactionId);
    setDeleteError(null);
    try {
      await deleteTransaction(transactionToDelete.transactionId);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("portfolio:refresh"));
      }
      await fetchTransactions();
      await onDeleted?.();
      setTransactionToDelete(null);
    } catch (error) {
      console.error("Failed to delete transaction", error);
      setDeleteError(t("errors.deleteFailed"));
    } finally {
      setDeletingId(null);
    }
  }

  function toggleDetail(transaction: TransactionResponse) {
    const id = transaction.transactionId;
    if (expandedDetailId === id) {
      setExpandedDetailId(null);
      return;
    }
    // Accordion: opening a detail closes any inline editor and kebab menu.
    setInlineEditId(null);
    setOpenMenuId(null);
    setExpandedDetailId(id);
    setDetailData(null);
    setDetailError(null);
    detailReqRef.current = id;
    if (!id) {
      setDetailLoading(false);
      return;
    }
    setDetailLoading(true);
    getTransactionDetails(id)
      .then((details) => {
        if (detailReqRef.current === id) setDetailData(details);
      })
      .catch((error) => {
        console.error("Failed to load transaction details", error);
        if (detailReqRef.current === id) setDetailError(t("errors.detailFailed"));
      })
      .finally(() => {
        if (detailReqRef.current === id) setDetailLoading(false);
      });
  }

  if (loading) {
    return <TransactionsLoadingState />;
  }

  if (transactions.length === 0) {
    return (
      <TransactionsEmptyState
        onAdd={() => openAddTransactionModal({ skipSourceChooser: true })}
        onImport={() => router.push("/settings/connections")}
      />
    );
  }

  return (
    <div className="mt-0 bg-transparent px-0 pb-0 pt-0">
      <div className="space-y-3 md:space-y-4">
        <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex flex-wrap items-center gap-1.5 md:gap-3">
              <FilterSelect
                label={t("filters.allTypes")}
                onChange={(event) => setTypeFilter(event.target.value as TransactionFilter)}
                value={typeFilter}
              >
                <option value="ALL">{t("filters.allTypes")}</option>
                <option value="BUY">{tType("BUY")}</option>
                <option value="SELL">{tType("SELL")}</option>
                <option value="TRANSFER">{tType("TRANSFER")}</option>
                {/* ADR-0029: /me/transactions no longer lists DIVIDEND rows (they
                    live in Portfolio > Dividendos / /me/dividends), so the Dividend
                    filter would be permanently empty here. The badge + type union
                    keep DIVIDEND for robustness if a legacy row ever appears. */}
              </FilterSelect>

              <FilterSelect
                label={t("filters.allAssets")}
                onChange={(event) => setAssetFilter(event.target.value)}
                value={assetFilter}
              >
                <option value="ALL">{t("filters.allAssets")}</option>
                {assetOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </FilterSelect>
            </div>

          </div>

          <div className="flex items-center justify-between gap-3 md:justify-end">
            <div className="hidden text-[0.76rem] font-medium text-[#8a94a6] md:block">
              {t("showing", { shown: String(filteredTransactions.length), total: String(transactions.length) })}
            </div>
            <button
              className="flex h-8 items-center gap-1.5 rounded-[0.65rem] border border-[#232931] bg-[#14191f] px-3 text-[0.72rem] font-medium text-white shadow-none transition hover:border-[#2f3742] hover:bg-[#181d24] md:h-auto md:gap-2 md:rounded-[0.95rem] md:px-4 md:py-2.5 md:text-[0.82rem] md:shadow-[0_16px_34px_rgba(0,0,0,0.16)]"
              onClick={handleExportCsv}
              type="button"
            >
              {tPage("exportCsv")}
            </button>
          </div>
        </div>

        <section className="relative mt-2 overflow-hidden rounded-xl border border-white/5 bg-slate-900/50 md:hidden" data-testid="transactions-list">
          <div className="border-b border-white/5 px-3 py-2.5">
            <h2 className="text-[0.9375rem] font-semibold text-white">{t("mobileTitle")}</h2>
          </div>
          {mobileAssetSummaries.length ? (
            <div className="divide-y divide-white/5">
              {mobileAssetSummaries.map((asset) => (
                <MobileAssetActionRow
                  asset={asset}
                  isMenuOpen={activeMobileMenuKey === asset.key}
                  key={asset.key}
                  onAddTransaction={openAssetAddForm}
                  onMenuToggle={() => setActiveMobileMenuKey((current) => current === asset.key ? null : asset.key)}
                  onOpenPanel={() => {
                    setActiveMobileMenuKey(null);
                    setMobileAssetPanel(asset);
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="px-0 py-6 text-[0.8125rem] text-[#7f8aa3]">
              {t("mobileEmpty")}
            </div>
          )}
        </section>

        <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm whitespace-nowrap">
          <thead>
            <tr className="text-left text-[0.72rem] font-medium uppercase tracking-[0.18em] text-[#71819b] [box-shadow:inset_0_-1px_0_#1a1f29]">
              <th className="pb-4 pr-4 font-medium">{t("columns.type")}</th>
              <th className="px-4 pb-4 font-medium">{t("columns.date")}</th>
              <th className="px-4 pb-4 font-medium">{t("columns.assets")}</th>
              <th className="px-4 pb-4 text-right font-medium">{t("columns.price")}</th>
              <th className="px-4 pb-4 text-right font-medium">{t("columns.amount")}</th>
              <th className="px-4 pb-4 text-right font-medium">{t("columns.fees")}</th>
              <th className="px-4 pb-4 text-right font-medium">{t("columns.notes")}</th>
              <th className="pb-4 pl-4 text-center font-medium">{t("columns.actions")}</th>
            </tr>
          </thead>

          <tbody>
            {filteredTransactions.map((transaction, index) => {
              const normalizedType = normalizeTransactionType(transaction.transactionType);
              const isBuy = normalizedType === "BUY";
              const isSell = normalizedType === "SELL";
              const tradeDate = formatTradeDate(transaction);
              const amountPrefix = isBuy ? "+" : isSell ? "-" : "";
              const noteLabel = transaction.notes?.trim() ? transaction.notes : "--";
              const txCurrency = resolveTransactionCurrency(transaction.currency);
              const rowKey = transaction.transactionId || `${transaction.assetSymbol}-${transaction.transactionDate}-${index}`;
              const isRowEditing = inlineEditId === transaction.transactionId;
              const isRowDetailOpen = expandedDetailId === transaction.transactionId;
              const isLastRow = index === filteredTransactions.length - 1;

              return (
                <Fragment key={rowKey}>
                <tr
                  aria-expanded={isRowDetailOpen}
                  className={`transition [box-shadow:inset_0_-1px_0_#1a1f29] ${isRowEditing || isRowDetailOpen ? "bg-[#0f1319]" : "hover:bg-white/[0.02]"} ${isRowEditing ? "" : "cursor-pointer"}`}
                  onClick={() => {
                    if (isRowEditing) return;
                    toggleDetail(transaction);
                  }}
                  onKeyDown={(event) => {
                    if (isRowEditing) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggleDetail(transaction);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`inline-flex transition-transform ${isRowDetailOpen ? "text-[#4f74ff]" : "-rotate-90 text-[#6f7a8f]"}`}
                      >
                        <ChevronDownIcon className="h-3.5 w-3.5" />
                      </span>
                      <TransactionTypeBadge type={normalizedType} />
                      <span className="text-[0.84rem] font-semibold text-white">
                        {tType(txTypeKey(normalizedType))}
                      </span>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <div className="text-[0.82rem] font-medium text-slate-400" title={tradeDate.tooltip}>
                      {tradeDate.dateLabel}{tradeDate.timeLabel ? `, ${tradeDate.timeLabel}` : ""}
                      {tradeDate.zoneTag ? <span className="ml-1 text-[#6f7a8f]">({tradeDate.zoneTag})</span> : null}
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <AssetAvatar assetType={transaction.assetType} symbol={transaction.assetSymbol} logoUrl={resolveLogo(transaction.assetSymbol, transaction.assetType, transaction.logoUrl)} />
                      <div className="min-w-0">
                        <p className="text-[0.86rem] font-medium text-white">{resolveTransactionName(transaction.assetSymbol, transaction.assetName)}</p>
                        <p className="mt-0.5 text-[0.74rem] font-medium text-slate-400">{transaction.assetSymbol.toUpperCase()}</p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4 text-right">
                    <span className="block text-[0.86rem] font-semibold text-white">
                      {formatMoneyByCurrency(transaction.pricePerUnit, txCurrency)}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-right">
                    <span className={`block text-[0.86rem] font-semibold ${isBuy ? "text-emerald-500" : isSell ? "text-rose-400" : "text-white"}`}>
                      {amountPrefix}{formatQuantity(transaction.quantity)} {transaction.assetSymbol.toUpperCase()}
                    </span>
                    <span className="mt-1 block text-[0.74rem] font-medium text-slate-400">
                      {formatMoneyByCurrency(transaction.totalValue, txCurrency)}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-right">
                    <span className="block text-[0.84rem] font-semibold text-white">
                      {transaction.fee > 0 ? formatMoneyByCurrency(transaction.fee, txCurrency) : "--"}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-right">
                    <span className="inline-block max-w-[160px] truncate text-[0.82rem] font-medium text-white">
                      {noteLabel}
                    </span>
                  </td>

                  <td className="px-5 py-4">
                    <div className="relative flex items-center justify-center" data-row-actions="true">
                      <button
                        aria-expanded={openMenuId === transaction.transactionId}
                        aria-haspopup="menu"
                        aria-label={t("rowActions")}
                        className={`rounded-full p-1.5 transition hover:bg-[#1c2533] hover:text-white ${openMenuId === transaction.transactionId ? "bg-[#1c2533] text-white" : "text-[#8a94a6]"}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpenMenuId((current) => (current === transaction.transactionId ? null : transaction.transactionId));
                        }}
                        onKeyDown={(event) => event.stopPropagation()}
                        type="button"
                      >
                        <MoreActionsIcon className="h-4 w-4" />
                      </button>
                      {openMenuId === transaction.transactionId ? (
                        <div
                          className={`absolute right-0 z-40 min-w-[150px] overflow-hidden rounded-xl border border-[#262d3a] bg-[#0f1319] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.55)] ${isLastRow ? "bottom-full mb-1" : "top-full mt-1"}`}
                          role="menu"
                        >
                          <button
                            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.82rem] font-semibold text-[#dce4f2] transition hover:bg-[#171d26] hover:text-white"
                            onClick={(event) => {
                              event.stopPropagation();
                              startInlineEdit(transaction);
                            }}
                            role="menuitem"
                            type="button"
                          >
                            <EditIcon className="h-4 w-4" />
                            {tc("edit")}
                          </button>
                          <button
                            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.82rem] font-semibold text-[#ff7b8c] transition hover:bg-[#211219] hover:text-[#ff9aa7]"
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpenMenuId(null);
                              setDeleteError(null);
                              setTransactionToDelete(transaction);
                            }}
                            role="menuitem"
                            type="button"
                          >
                            <DeleteIcon className="h-4 w-4" />
                            {tc("delete")}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </td>
                </tr>
                {isRowDetailOpen && !isRowEditing ? (
                  <tr className="bg-[#0f1319] [box-shadow:inset_0_-1px_0_#1a1f29]">
                    <td className="px-5 py-4" colSpan={8}>
                      <InlineTransactionDetail
                        details={detailData}
                        error={detailError}
                        loading={detailLoading}
                        logoUrl={resolveLogo(transaction.assetSymbol, transaction.assetType, transaction.logoUrl)}
                        transaction={transaction}
                      />
                    </td>
                  </tr>
                ) : null}
                {isRowEditing ? (
                  <InlineTransactionEditor
                    breakdown={inlineBreakdown}
                    loadingPolicy={inlineEditLoading}
                    onCancel={() => setInlineEditId(null)}
                    onSaved={handleInlineSaved}
                    source={inlineSource}
                    transaction={transaction}
                    transferType={inlineTransferType}
                  />
                ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        </div>

        <div className="hidden flex-col gap-3 border-t border-[#222b39] px-5 py-3.5 text-[0.72rem] font-medium text-[#8a94a6] md:flex md:flex-row md:items-center md:justify-between">
          <div>{t("pagination.range", { count: String(filteredTransactions.length) })}</div>
          <div className="flex items-center gap-3">
            <span className="flex h-7 min-w-7 items-center justify-center rounded-[0.55rem] bg-[#3861fb] px-2 text-white">{1}</span>
            <div className="flex items-center gap-2 rounded-[0.65rem] border border-[#2a3344] bg-[#161d29] px-3 py-1.5">
              <span>{t("pagination.rows")}</span>
              <span className="font-semibold text-white">{20}</span>
            </div>
          </div>
        </div>
      </div>

      <AddTransactionModal
        initialAsset={draftAsset}
        initialDraft={draftTransaction}
        editingTransactionId={editingId}
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setDraftAsset(null);
          setDraftTransaction(null);
          setEditingId(null);
        }}
        onCreated={async () => {
          await fetchTransactions();
          await onDeleted?.();
        }}
        suggestedAssets={draftAsset ? [draftAsset] : []}
      />

      <DeleteTransactionDialog
        error={deleteError}
        isDeleting={Boolean(transactionToDelete && deletingId === transactionToDelete.transactionId)}
        isOpen={Boolean(transactionToDelete)}
        onClose={() => {
          if (deletingId) return;
          setDeleteError(null);
          setTransactionToDelete(null);
        }}
        onConfirm={handleDeleteTransaction}
        transaction={transactionToDelete}
      />

      <MobileAssetActionPanel
        asset={mobileAssetPanel}
        onAddTransaction={openAssetAddForm}
        onClose={() => setMobileAssetPanel(null)}
        onDeleteTransaction={(transaction) => {
          setMobileAssetPanel(null);
          setDeleteError(null);
          setTransactionToDelete(transaction);
        }}
        onEditTransaction={(transaction) => {
          setMobileAssetPanel(null);
          void handleEditTransaction(transaction);
        }}
        onRegisterTransfer={(asset) => openAssetTransactionForm(asset, "TRANSFER")}
      />
    </div>
  );
}

function TransactionsLoadingState() {
  return (
    <div className="mt-0 bg-[#121214] px-0 pb-0 pt-0">
      <div className="mb-4 flex items-center justify-between pt-0">
        <div className="flex items-center gap-3">
          <div className="h-[2.6rem] w-[7.75rem] animate-pulse rounded-[0.75rem] bg-[#2b3042]" />
          <div className="h-[2.6rem] w-[8.2rem] animate-pulse rounded-[0.75rem] bg-[#2b3042]" />
        </div>
        <div className="h-4 w-40 animate-pulse rounded-full bg-[#181d26]" />
      </div>

      <div className="overflow-hidden rounded-lg border border-zinc-800/60 bg-[#121214]">
        <div className="grid grid-cols-[1.1fr_1.3fr_1.2fr_0.9fr_1fr_0.75fr_0.8fr_0.7fr] gap-4 border-b border-zinc-800/60 bg-zinc-900/40 px-5 py-3.5">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="h-3 animate-pulse rounded-full bg-[#1d232d]" />
          ))}
        </div>

        <div className="divide-y divide-[#222b39]">
          {Array.from({ length: 4 }).map((_, index) => (
            <div className="grid grid-cols-[1.1fr_1.3fr_1.2fr_0.9fr_1fr_0.75fr_0.8fr_0.7fr] gap-4 px-5 py-4" key={index}>
              <div className="flex items-center gap-3">
                <div className="h-6 w-6 animate-pulse rounded-full bg-[#1f2530]" />
                <div className="h-4 w-16 animate-pulse rounded-full bg-[#1b2029]" />
              </div>
              <div className="h-4 w-28 animate-pulse rounded-full bg-[#1b2029]" />
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 animate-pulse rounded-full bg-[#1f2530]" />
                <div className="space-y-2">
                  <div className="h-4 w-24 animate-pulse rounded-full bg-[#1b2029]" />
                  <div className="h-3 w-12 animate-pulse rounded-full bg-[#171c24]" />
                </div>
              </div>
              <div className="ml-auto h-4 w-20 animate-pulse rounded-full bg-[#1b2029]" />
              <div className="ml-auto space-y-2">
                <div className="h-4 w-24 animate-pulse rounded-full bg-[#1b2029]" />
                <div className="h-3 w-16 animate-pulse rounded-full bg-[#171c24]" />
              </div>
              <div className="ml-auto h-4 w-12 animate-pulse rounded-full bg-[#1b2029]" />
              <div className="ml-auto h-4 w-16 animate-pulse rounded-full bg-[#1b2029]" />
              <div className="ml-auto flex gap-2">
                <div className="h-7 w-7 animate-pulse rounded-full bg-[#1b2029]" />
                <div className="h-7 w-7 animate-pulse rounded-full bg-[#1b2029]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Serializes transactions to CSV (serialization only — no money arithmetic, per
// the money-handling policy). Headers stay in English as a stable data-export
// contract; the values are the raw backend fields.
function buildTransactionsCsv(rows: TransactionResponse[]): string {
  const header = ["Date", "Type", "Asset", "Asset type", "Quantity", "Price per unit", "Total value", "Fee", "Currency"];
  const escape = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = rows.map((row) =>
    [
      row.executedAtUtc ?? row.transactionDate,
      row.transactionType,
      row.assetSymbol,
      row.assetType,
      row.quantity,
      row.pricePerUnit,
      row.totalValue,
      row.fee,
      row.currency ?? "",
    ]
      .map(escape)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n");
}

function TransactionsEmptyState({ onAdd, onImport }: { onAdd: () => void; onImport: () => void }) {
  const t = useTranslations("transactions.empty");
  return (
    <div className="mt-0 bg-[#121214] px-0 pb-0 pt-0">
      <div className="rounded-[1rem] border border-zinc-800/60 bg-[#121214] px-6 py-14 text-center shadow-[0_20px_70px_rgba(0,0,0,0.18)]">
        <p className="text-[0.9rem] font-semibold text-white">{t("title")}</p>
        <p className="mt-2 text-[0.82rem] text-[#8a94a6]">{t("body")}</p>
        <div className="mt-5 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          <button
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0e7a4f] px-4 text-[0.82rem] font-semibold text-white transition hover:bg-[#11945f] active:brightness-110"
            onClick={onAdd}
            type="button"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            {t("addAction")}
          </button>
          <button
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#2f3742] bg-transparent px-4 text-[0.82rem] font-medium text-[#c7d0dc] transition hover:border-[#3a444f] hover:bg-[#181d24]"
            onClick={onImport}
            type="button"
          >
            {t("importAction")}
          </button>
        </div>
      </div>
    </div>
  );
}

function FilterSelect({
  children,
  label,
  onChange,
  value,
}: {
  children: React.ReactNode;
  label: string;
  onChange: React.ChangeEventHandler<HTMLSelectElement>;
  value: string;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        className="h-8 w-[8.25rem] appearance-none rounded-[0.55rem] border border-[#2a3344] bg-[#242a3a] py-0 pl-2.5 pr-8 text-[0.6875rem] font-semibold text-white outline-none transition hover:bg-[#2c3346] md:h-auto md:w-auto md:rounded-[0.75rem] md:bg-[#2b3042] md:py-2.5 md:pl-3.5 md:pr-10 md:text-[0.82rem]"
        onChange={onChange}
        value={value}
      >
        {children}
      </select>
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#8a94a6] md:right-3">
        <ChevronDownIcon className="h-2.5 w-2.5 md:h-3.5 md:w-3.5" />
      </span>
    </label>
  );
}

function TransactionTypeBadge({ type }: { type: TransactionFilter }) {
  if (type === "BUY") {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#16c784] text-white">
        <ArrowIcon direction="up" className="h-3 w-3" />
      </span>
    );
  }

  if (type === "SELL") {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#ea3943] text-white">
        <ArrowIcon direction="down" className="h-3 w-3" />
      </span>
    );
  }

  if (type === "DIVIDEND") {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#a855f7] text-white">
        <DividendIcon className="h-3 w-3" />
      </span>
    );
  }

  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3861fb] text-white">
      <TransferIcon className="h-3 w-3" />
    </span>
  );
}

function DividendIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v9M14.3 9.4a2.3 2.3 0 0 0-2.3-1.4c-1.3 0-2.3.8-2.3 1.9 0 2.6 4.6 1.3 4.6 3.9 0 1.1-1 1.9-2.3 1.9a2.3 2.3 0 0 1-2.3-1.4" />
    </svg>
  );
}


// Local datetime-local input value ("YYYY-MM-DDTHH:mm") in the viewer's zone.
// updateTransaction re-appends the offset via toOffsetDateTime on submit, so we
// feed it the same local shape the modal's DateTimePicker produced.
function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Broker display name for an imported source; null when unknown (callers fall back to copy).
function sourceLabel(source?: string): string | null {
  if (source === "DRIVEWEALTH") return "DriveWealth";
  if (source === "GBM_STATEMENT" || source === "GBM_EQUITY") return "GBM";
  return source ?? null;
}

const TX_TYPE_KEYS = ["BUY", "SELL", "DIVIDEND", "TRANSFER"] as const;

// Catalog key under `txType` for a normalized transaction type (unknown → TRANSFER, as before).
function txTypeKey(type: string): (typeof TX_TYPE_KEYS)[number] {
  return (TX_TYPE_KEYS as readonly string[]).includes(type) ? (type as (typeof TX_TYPE_KEYS)[number]) : "TRANSFER";
}

// Registration instant (createdAt, a UTC timestamp) in the viewer's local time.
// This is the "Registrado el ..." line — deliberately kept separate from the
// operation date so the two are never confused.
function formatRegisteredAt(iso: string, format: ReturnType<typeof useFormatter>): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  return format.dateTime(date, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <rect height="9" rx="2" strokeWidth="1.8" width="14" x="5" y="11" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function EditorField({ label, children, highlight = false, locked = false }: { label: string; children: React.ReactNode; highlight?: boolean; locked?: boolean }) {
  const shell = locked
    ? "border-[#232931] bg-[#14191f] opacity-60"
    : highlight
      ? "border-[#2f4a8a] bg-[#121a2b]"
      : "border-[#232931] bg-[#14191f]";
  return (
    <div className={`rounded-[0.7rem] border px-2.5 py-1.5 ${shell}`}>
      <span className="flex items-center gap-1 text-[0.5625rem] font-bold uppercase tracking-[0.14em] text-[#6f7a8f]">
        {label}
        {locked ? <LockIcon className="h-2.5 w-2.5" /> : null}
      </span>
      <div className="mt-1 flex items-center gap-1.5">{children}</div>
    </div>
  );
}

// Decompose a flat fee into the Comisión/IVA split used to SEED the edit form when
// there is no stored breakdown. MXN broker fees (BMV/GBM) include 16% IVA, so we
// back it out — commission = fee / 1.16, IVA = remainder — which both preserves the
// exact total AND reproduces the same split the create wizard shows (19.17 → 16.53
// + 2.64). USD carries no IVA, so the whole fee is commission. This is only a seed:
// nothing is persisted unless the user actually edits a cost field (see feePayload).
function decomposeFeeToSplit(fee: number, currency: CurrencyCode): { commission: string; iva: string } {
  if (!(fee > 0)) return { commission: "", iva: "" };
  if (currency !== "MXN") return { commission: String(fee), iva: "" };
  const commission = Math.round((fee / 1.16) * 100) / 100;
  const iva = Math.round((fee - commission) * 100) / 100;
  return { commission: String(commission), iva: String(iva) };
}

// S4/S5: in-situ editor rendered as a full-width row beneath the transaction.
// Save commits through updateTransaction with a submit guard so one click is
// exactly one PUT, then onSaved refreshes and collapses the row back to S2.
function InlineTransactionEditor({
  breakdown,
  loadingPolicy = false,
  onCancel,
  onSaved,
  source,
  transaction,
  transferType,
}: {
  breakdown?: FrictionBreakdown | null;
  loadingPolicy?: boolean;
  onCancel: () => void;
  onSaved: () => void | Promise<void>;
  source?: string;
  transaction: TransactionResponse;
  transferType?: TransferDirection;
}) {
  const t = useTranslations("transactions.editor");
  const tc = useTranslations("common");
  const isTransfer = normalizeTransactionType(transaction.transactionType) === "TRANSFER";
  // ADR-0007: imported transactions (DriveWealth / GBM) are the broker's
  // authoritative record — only Notes is editable; financial fields are locked.
  // While the source is still loading we keep them locked (safe default).
  const manual = source === "MANUAL";
  const financialLocked = loadingPolicy || !manual;
  const mode = normalizeTransactionMode(transaction.transactionType);
  const isBond = (transaction.assetType ?? "").toUpperCase().includes("BOND");
  const feeCurrency: CurrencyCode = transaction.currency === "MXN" ? "MXN" : "USD";
  // ADR-0005 parity on edit: the Comisión/IVA split is available for MANUAL
  // BUY/SELL of non-bond assets — same gate as the create wizard. Bonds,
  // transfers, dividends and imported/locked rows keep the single flat fee.
  // A stored breakdown carrying otherFees can't be represented by the inline
  // Comisión/IVA split (there is no otherFees field here), so fall back to the flat
  // fee to avoid dropping it on save — manual entries virtually never carry it.
  const hasOtherFees = (breakdown?.otherFees ?? 0) > 0;
  const usesSplit = manual && (mode === "BUY" || mode === "SELL") && !isBond && !hasOtherFees;
  const [quantity, setQuantity] = useState(String(transaction.quantity ?? ""));
  const [price, setPrice] = useState(transaction.pricePerUnit ? String(transaction.pricePerUnit) : "");
  const [fee, setFee] = useState(transaction.fee > 0 ? String(transaction.fee) : "");
  // Split seed: decompose the flat fee into Comisión/IVA (MXN backs out 16%) so the
  // effective total is preserved and the form mirrors the create wizard. A stored
  // breakdown (if any) refines this once the details fetch resolves.
  const initialSplit = decomposeFeeToSplit(transaction.fee, feeCurrency);
  const [brokerCommission, setBrokerCommission] = useState(initialSplit.commission);
  const [brokerIva, setBrokerIva] = useState(initialSplit.iva);
  const [ivaTouched, setIvaTouched] = useState(false);
  const splitUserTouchedRef = useRef(false);
  const breakdownAppliedRef = useRef(false);
  const [notes, setNotes] = useState(transaction.notes ?? "");
  // ADR fecha de operación: preload the plaza wall-clock LITERALLY from
  // localExecutionTime (matches the list, no browser-zone shift); legacy rows
  // without the binomial fall back to transactionDate in the browser zone.
  const [date, setDate] = useState(() =>
    transaction.localExecutionTime
      ? localExecutionTimeToInput(transaction.localExecutionTime)
      : toLocalDateTimeInput(transaction.transactionDate),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLInputElement>(null);

  // Focus the first editable field once the edit policy is known.
  useEffect(() => {
    if (loadingPolicy) return;
    (manual ? dateRef : notesRef).current?.focus();
  }, [loadingPolicy, manual]);

  // The stored breakdown arrives async (after the details fetch). Apply it once as
  // the split seed, but never after the user has started editing the cost fields —
  // so a real persisted Comisión/IVA split is reconstructed without clobbering edits.
  useEffect(() => {
    if (breakdownAppliedRef.current || splitUserTouchedRef.current) return;
    if (breakdown?.brokerCommission != null) {
      setBrokerCommission(String(breakdown.brokerCommission));
      setBrokerIva(breakdown.brokerIva != null ? String(breakdown.brokerIva) : "");
      setIvaTouched(true);
      breakdownAppliedRef.current = true;
    }
  }, [breakdown]);

  const quantityValue = Number.parseFloat(quantity) || 0;
  const priceValue = Number.parseFloat(price) || 0;
  const feeValue = Number.parseFloat(fee) || 0;
  const commissionValue = Number.parseFloat(brokerCommission) || 0;
  const ivaValue = Number.parseFloat(brokerIva) || 0;
  const effectiveFee = usesSplit ? commissionValue + ivaValue : feeValue;
  // "Total spent" with costs (the backend's netAmount): BUY adds the fee, SELL
  // subtracts it. Mirrors the create wizard, which already includes costs.
  const grossValue = priceValue * quantityValue;
  const editorType = normalizeTransactionType(transaction.transactionType);
  const totalValue =
    editorType === "SELL"
      ? Math.max(grossValue - effectiveFee, 0)
      : editorType === "BUY"
        ? grossValue + effectiveFee
        : grossValue;

  // Only send the split when the user engaged the cost fields OR a stored split was
  // reconstructed; otherwise an edit unrelated to costs keeps the original flat fee
  // untouched (no silently-invented breakdown). buildFeePayload enforces the
  // ADR-0005 mutual exclusivity of the split vs the single `fee`.
  function feePayload() {
    const sendSplit = usesSplit && (splitUserTouchedRef.current || breakdownAppliedRef.current);
    return buildFeePayload(sendSplit, commissionValue, ivaValue, feeValue);
  }

  // IVA auto-derives at 16% of the commission for MXN until the user edits IVA by
  // hand (parity with the create wizard); USD never auto-fills IVA. The 16% lives
  // only in the UI — the backend receives IVA as an absolute amount (ADR-0005).
  function handleCommissionChange(next: string) {
    splitUserTouchedRef.current = true;
    setBrokerCommission(next);
    if (feeCurrency === "MXN" && !ivaTouched) {
      const c = Number.parseFloat(next);
      setBrokerIva(Number.isFinite(c) && c > 0 ? (c * 0.16).toFixed(2) : "");
    }
  }

  function handleIvaChange(next: string) {
    splitUserTouchedRef.current = true;
    setIvaTouched(true);
    setBrokerIva(next);
  }

  async function handleSave() {
    if (submitting || loadingPolicy) return;
    if (manual) {
      if (!(quantityValue > 0)) {
        setError(t("errors.quantityPositive"));
        return;
      }
      if (!isTransfer && !(priceValue > 0)) {
        setError(t("errors.priceInvalid"));
        return;
      }
    }
    setError(null);
    setSubmitting(true);
    // ADR fecha de operación: PUT the plaza wall-clock (localExecutionTime) when the
    // row has a stored zone, so the backend re-interprets it in that plaza (no
    // browser-zone shift); legacy rows without a zone keep transactionDate.
    const dateField = transaction.executionZoneId
      ? { localExecutionTime: inputToLocalExecutionTime(date) }
      : { transactionDate: date };
    try {
      // Imported rows send their original (locked) financial values unchanged, so
      // the backend sees a notes-only edit and accepts it (ADR-0007).
      await updateTransaction(transaction.transactionId, {
        assetSymbol: transaction.assetSymbol,
        assetType: transaction.assetType,
        quantity: quantityValue,
        pricePerUnit: isTransfer ? undefined : priceValue,
        ...feePayload(),
        notes: notes.trim() || undefined,
        ...dateField,
        transferType: isTransfer ? transferType : undefined,
      });
      await onSaved();
    } catch (updateError) {
      // Backend defense: a financial change on an imported row returns 409.
      if (updateError instanceof ApiError && updateError.status === 409) {
        setError(t("errors.brokerLocked"));
      } else {
        setError(t("errors.updateFailed"));
      }
      setSubmitting(false);
    }
  }

  return (
    <tr className="bg-[#0f1319] [box-shadow:inset_0_-1px_0_#1a1f29]">
      <td className="px-5 py-4" colSpan={8}>
        <div
          data-testid="inline-transaction-editor"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              onCancel();
            }
          }}
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#3861fb]/35 bg-[#3861fb]/[0.12] px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-[0.12em] text-[#4f74ff]">
              {t("badge")}
            </span>
            <span className="text-[0.84rem] font-semibold text-white">{resolveTransactionName(transaction.assetSymbol, transaction.assetName)}</span>
            <span className="text-[0.74rem] text-[#7f8aa3]">{transaction.assetSymbol.toUpperCase()}</span>
          </div>

          {!loadingPolicy && !manual ? (
            <div className="mb-3 flex items-start gap-2.5 rounded-[0.7rem] border border-[#e8b41f]/30 bg-[#e8b41f]/[0.08] px-3 py-2 text-[0.78rem] text-[#f0d79a]">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#e8b41f]" />
              <p>
                <span className="font-semibold text-[#ffe7b0]">{t("brokerRecord", { source: sourceLabel(source) ?? t("importedSource") })}</span>{" "}
                {t.rich("brokerRecordBody", { b: (chunks) => <span className="font-semibold text-[#ffe7b0]">{chunks}</span> })}
              </p>
            </div>
          ) : null}

          <div className={`grid grid-cols-2 gap-2 ${usesSplit ? "md:grid-cols-6" : "md:grid-cols-5"}`}>
            <EditorField label={t("date")} locked={financialLocked}>
              <input
                className="w-full bg-transparent text-[0.82rem] font-semibold text-white outline-none disabled:cursor-not-allowed disabled:text-[#8a94a6]"
                disabled={financialLocked}
                onChange={(event) => setDate(event.target.value)}
                ref={dateRef}
                type="datetime-local"
                value={date}
              />
            </EditorField>
            {!isTransfer ? (
              <EditorField label={t("pricePerUnit")} locked={financialLocked}>
                <span className="text-[0.8rem] font-semibold text-[#7f8aa3]">$</span>
                <input
                  className="w-full bg-transparent text-[0.82rem] font-semibold text-white outline-none placeholder:text-[#5f6a7e] disabled:cursor-not-allowed disabled:text-[#8a94a6]"
                  disabled={financialLocked}
                  inputMode="decimal"
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="0.00"
                  step="any"
                  type="number"
                  value={price}
                />
              </EditorField>
            ) : null}
            <EditorField label={t("quantity")} locked={financialLocked}>
              <input
                className="w-full bg-transparent text-[0.82rem] font-semibold text-white outline-none placeholder:text-[#5f6a7e] disabled:cursor-not-allowed disabled:text-[#8a94a6]"
                disabled={financialLocked}
                inputMode="decimal"
                onChange={(event) => setQuantity(event.target.value)}
                placeholder="0.00"
                step="any"
                type="number"
                value={quantity}
              />
            </EditorField>
            {usesSplit ? (
              <>
                <EditorField label={t("commission")} locked={financialLocked}>
                  <span className="text-[0.8rem] font-semibold text-[#7f8aa3]">$</span>
                  <input
                    className="w-full bg-transparent text-[0.82rem] font-semibold text-white outline-none placeholder:text-[#5f6a7e] disabled:cursor-not-allowed disabled:text-[#8a94a6]"
                    data-testid="edit-broker-commission"
                    disabled={financialLocked}
                    inputMode="decimal"
                    onChange={(event) => handleCommissionChange(event.target.value)}
                    placeholder="0.00"
                    step="any"
                    type="number"
                    value={brokerCommission}
                  />
                </EditorField>
                <EditorField label={feeCurrency === "MXN" ? t("iva16") : t("iva")} locked={financialLocked}>
                  <span className="text-[0.8rem] font-semibold text-[#7f8aa3]">$</span>
                  <input
                    className="w-full bg-transparent text-[0.82rem] font-semibold text-white outline-none placeholder:text-[#5f6a7e] disabled:cursor-not-allowed disabled:text-[#8a94a6]"
                    data-testid="edit-broker-iva"
                    disabled={financialLocked}
                    inputMode="decimal"
                    onChange={(event) => handleIvaChange(event.target.value)}
                    placeholder="0.00"
                    step="any"
                    type="number"
                    value={brokerIva}
                  />
                </EditorField>
              </>
            ) : (
              <EditorField label={t("fees")} locked={financialLocked}>
                <span className="text-[0.8rem] font-semibold text-[#7f8aa3]">$</span>
                <input
                  className="w-full bg-transparent text-[0.82rem] font-semibold text-white outline-none placeholder:text-[#5f6a7e] disabled:cursor-not-allowed disabled:text-[#8a94a6]"
                  disabled={financialLocked}
                  inputMode="decimal"
                  onChange={(event) => setFee(event.target.value)}
                  placeholder="0.00"
                  step="any"
                  type="number"
                  value={fee}
                />
              </EditorField>
            )}
            <EditorField highlight={!loadingPolicy && !manual} label={t("notes")}>
              <input
                className="w-full bg-transparent text-[0.82rem] font-semibold text-white outline-none placeholder:text-[#5f6a7e] disabled:cursor-not-allowed disabled:text-[#8a94a6]"
                disabled={loadingPolicy}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t("notesPlaceholder")}
                ref={notesRef}
                type="text"
                value={notes}
              />
            </EditorField>
          </div>

          {usesSplit ? (
            <p className="mt-2 px-1 text-[0.72rem] text-[#7f8aa3]">
              {t("totalCosts")}{" "}
              <span className="font-semibold text-white" data-testid="edit-total-costs">{formatFeeCurrency(effectiveFee, feeCurrency)}</span>
            </p>
          ) : null}

          <ProblemAlert message={error} />

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="mr-auto">
              <p className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-[#6f7a8f]">{t("totalSpent")}</p>
              <p className="mt-0.5 text-[0.95rem] font-semibold text-white">{formatMoneyByCurrency(totalValue, resolveTransactionCurrency(transaction.currency))}</p>
            </div>
            <button
              className="rounded-[0.7rem] border border-[#232931] bg-[#171d28] px-4 py-2 text-[0.82rem] font-semibold text-[#dce4f2] transition hover:bg-[#20283a] disabled:cursor-not-allowed disabled:opacity-55"
              disabled={submitting}
              onClick={onCancel}
              type="button"
            >
              {tc("cancel")}
            </button>
            <button
              className="rounded-[0.7rem] bg-[#3861fb] px-5 py-2 text-[0.82rem] font-semibold text-white transition hover:bg-[#4f74ff] disabled:cursor-not-allowed disabled:opacity-55"
              disabled={submitting || loadingPolicy}
              onClick={handleSave}
              type="button"
            >
              {submitting ? t("saving") : loadingPolicy ? t("verifying") : manual ? t("save") : t("saveNotes")}
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}

function MobileAssetActionRow({
  asset,
  isMenuOpen,
  onAddTransaction,
  onMenuToggle,
  onOpenPanel,
}: {
  asset: AssetActionSummary;
  isMenuOpen: boolean;
  onAddTransaction: (asset: AssetActionSummary) => void;
  onMenuToggle: () => void;
  onOpenPanel: () => void;
}) {
  const t = useTranslations("transactions.mobile");
  return (
    <div
      className="relative px-3 py-1 transition-colors hover:bg-white/5"
      data-mobile-asset-actions="true"
    >
      <div className="grid h-9 grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)_auto] items-center gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <AssetAvatar assetType={asset.assetType} logoUrl={asset.logoUrl} size="sm" symbol={asset.symbol} />
          <div className="min-w-0">
            <p className="truncate text-[0.8125rem] font-medium leading-none text-white">{asset.symbol}</p>
            <p className="mt-0.5 truncate text-[10px] leading-none text-slate-400">{asset.name}</p>
          </div>
        </div>

        <div className="min-w-0 text-right">
          <div className="flex items-center justify-end gap-1.5">
            <MiniSparkline positive={asset.netQuantity >= 0} />
            <p className={`truncate text-[0.75rem] font-medium leading-none ${asset.netQuantity >= 0 ? "text-emerald-400/90" : "text-rose-400/80"}`}>{formatSignedQuantity(asset.netQuantity, asset.symbol)}</p>
          </div>
          <p className="mt-0.5 text-[10px] leading-none text-slate-400">{formatMoneyByCurrency(asset.grossValue, asset.currency)}</p>
        </div>

        <button
          aria-expanded={isMenuOpen}
          aria-label={t("openActions", { symbol: asset.symbol })}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[0.55rem] bg-[#16213e] text-[#4f7bff] transition hover:bg-[#1b2a4e] hover:text-white"
          onClick={(event) => {
            event.stopPropagation();
            onMenuToggle();
          }}
          type="button"
        >
          <MoreActionsIcon className="h-4 w-4" />
        </button>
      </div>

      {isMenuOpen ? (
        <div
          className="mb-1 mt-1.5 overflow-hidden rounded-2xl border border-[#262d3a] bg-[#101317]"
          data-mobile-asset-actions="true"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <MobileRowMenuAction
            icon={<EyeIcon className="h-4 w-4" />}
            label={t("viewMovements")}
            onClick={onOpenPanel}
          />
          <MobileRowMenuAction
            icon={<PlusIcon className="h-4 w-4" />}
            label={t("addTransaction")}
            onClick={() => onAddTransaction(asset)}
          />
        </div>
      ) : null}
    </div>
  );
}

function MobileRowMenuAction({
  destructive = false,
  icon,
  label,
  onClick,
}: {
  destructive?: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`flex h-11 w-full items-center gap-3 px-3 text-left text-[0.875rem] font-medium transition ${
        destructive
          ? "text-[#ff7b8c] hover:bg-[#211219] hover:text-[#ff9aa7]"
          : "text-[#dce4f2] hover:bg-[#171d26] hover:text-white"
      }`}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      type="button"
    >
      <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function TransactionMetric({
  label,
  truncate = false,
  value,
}: {
  label: string;
  truncate?: boolean;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-[#121720] px-2.5 py-2">
      <p className="text-[0.625rem] font-semibold uppercase tracking-[0.05em] text-[#6f7a8f]">{label}</p>
      <p className={`mt-1 text-[0.875rem] font-semibold text-white ${truncate ? "truncate" : ""}`}>{value}</p>
    </div>
  );
}

function MobileAssetActionPanel({
  asset,
  onAddTransaction,
  onClose,
  onDeleteTransaction,
  onEditTransaction,
  onRegisterTransfer,
}: {
  asset: AssetActionSummary | null;
  onAddTransaction: (asset: AssetActionSummary) => void;
  onClose: () => void;
  onDeleteTransaction: (transaction: TransactionResponse) => void;
  onEditTransaction: (transaction: TransactionResponse) => void;
  onRegisterTransfer: (asset: AssetActionSummary) => void;
}) {
  const t = useTranslations("transactions");
  const tType = useTranslations("txType");
  const tc = useTranslations("common");
  const format = useFormatter();
  const [activeTransactionActionId, setActiveTransactionActionId] = useState<string | null>(null);
  // Inline movement detail (View) inside the panel — replaces the removed
  // TransactionDetailsDialog. Accordion: one movement expanded at a time.
  const [viewTxKey, setViewTxKey] = useState<string | null>(null);
  const [viewDetail, setViewDetail] = useState<TransactionDetailsResponse | null>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const viewReqRef = useRef<string | null>(null);

  function toggleView(transaction: TransactionResponse, key: string) {
    setActiveTransactionActionId(null);
    if (viewTxKey === key) {
      setViewTxKey(null);
      return;
    }
    setViewTxKey(key);
    setViewDetail(null);
    setViewError(null);
    viewReqRef.current = key;
    if (!transaction.transactionId) {
      setViewLoading(false);
      return;
    }
    setViewLoading(true);
    getTransactionDetails(transaction.transactionId)
      .then((details) => {
        if (viewReqRef.current === key) setViewDetail(details);
      })
      .catch((error) => {
        console.error("Failed to load transaction details", error);
        if (viewReqRef.current === key) setViewError(t("errors.detailFailed"));
      })
      .finally(() => {
        if (viewReqRef.current === key) setViewLoading(false);
      });
  }

  useEffect(() => {
    setActiveTransactionActionId(null);
    setViewTxKey(null);
  }, [asset?.key]);

  useEffect(() => {
    if (!activeTransactionActionId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveTransactionActionId(null);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeTransactionActionId]);

  if (!asset) return null;

  return (
    <Modal
      hideDefaultCloseButton
      onClose={onClose}
      overlayClassName="bg-[#070a11]/76 backdrop-blur-[6px]"
      panelClassName="max-w-[430px] rounded-2xl border border-[#1f2430] bg-[#111317] px-0 py-0 text-white shadow-none ring-0"
    >
      <div className="px-4 pb-4 pt-3">
        <div className="flex max-h-14 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <AssetAvatar assetType={asset.assetType} logoUrl={asset.logoUrl} size="sm" symbol={asset.symbol} />
            <div className="min-w-0">
              <p className="truncate text-[1rem] font-semibold text-white">{asset.name}</p>
              <p className="mt-0.5 text-[0.6875rem] uppercase tracking-[0.05em] text-[#7f8aa3]">{asset.symbol}</p>
            </div>
          </div>
          <button
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#8a94a6] transition hover:bg-[#1b2130] hover:text-white"
            aria-label={tc("close")}
            onClick={onClose}
            type="button"
          >
            <span aria-hidden="true" className="text-[1.125rem] leading-none">&times;</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <TransactionMetric label={t("mobile.movements")} value={`${asset.movementCount}`} />
          <TransactionMetric label={asset.currency ? t("mobile.activityCurrency", { currency: asset.currency }) : t("mobile.activity")} value={formatMoneyByCurrency(asset.grossValue, asset.currency)} />
          <TransactionMetric label={t("mobile.netBalance")} value={formatSignedQuantity(asset.netQuantity, asset.symbol)} />
          <TransactionMetric
            label={t("mobile.lastRecord")}
            value={format.dateTime(new Date(asset.lastTransactionAt), { month: "short", day: "numeric" })}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <ActionPanelButton accent="emerald" label={t("mobile.addTransaction")} onClick={() => onAddTransaction(asset)} />
          <ActionPanelButton accent="blue" label={t("mobile.transfer")} onClick={() => onRegisterTransfer(asset)} />
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[0.625rem] font-semibold uppercase tracking-[0.05em] text-[#6f7a8f]">{t("mobile.latestMovements")}</p>
          </div>

          <div className="space-y-1.5">
            {asset.transactions.slice(0, 4).map((transaction, index) => {
              const type = normalizeTransactionType(transaction.transactionType);
              const amountColor =
                type === "BUY" ? "text-emerald-500" :
                type === "SELL" ? "text-rose-400" :
                type === "DIVIDEND" ? "text-[#c084fc]" :
                "text-white";
              const actionKey = transaction.transactionId || `${transaction.assetSymbol}-${transaction.transactionDate}-${index}`;

              return (
                <div
                  className="relative rounded-xl bg-[#121720] px-3 py-2 transition hover:bg-slate-800/30"
                  key={actionKey}
                >
                  <div className="flex min-h-11 items-center justify-between gap-2">
                    <button
                      aria-expanded={viewTxKey === actionKey}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                      onClick={() => toggleView(transaction, actionKey)}
                      type="button"
                    >
                      <div className="min-w-0">
                        <p className="text-[0.875rem] font-semibold text-white">
                          {tType(txTypeKey(type))}
                        </p>
                        <p className="mt-0.5 text-[0.6875rem] text-slate-400">
                          {format.dateTime(new Date(transaction.transactionDate), {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className={`text-[0.875rem] font-semibold ${amountColor}`}>
                          {formatQuantity(transaction.quantity)} {transaction.assetSymbol.toUpperCase()}
                        </p>
                        <p className="mt-0.5 text-[0.75rem] text-slate-400">{formatMoneyByCurrency(transaction.totalValue, asset.currency)}</p>
                      </div>
                    </button>

                    <button
                      aria-expanded={activeTransactionActionId === actionKey}
                      aria-label={t("mobile.openMovementActions", { symbol: transaction.assetSymbol })}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#182031] text-[#8ea1bb] transition hover:bg-[#20283b] hover:text-white"
                      onClick={() => setActiveTransactionActionId((current) => current === actionKey ? null : actionKey)}
                      type="button"
                    >
                      <MoreActionsIcon className="h-4 w-4" />
                    </button>
                  </div>

                  {activeTransactionActionId === actionKey ? (
                    <>
                      <button
                        aria-label={t("mobile.closeActions")}
                        className="fixed inset-0 z-[999] bg-black/20"
                        onClick={() => setActiveTransactionActionId(null)}
                        type="button"
                      />
                      <div className="fixed bottom-[6.75rem] left-1/2 z-[1000] w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 overflow-hidden rounded-2xl border border-[#262d3a] bg-[#101317]">
                        <MobileRowMenuAction
                          icon={<EyeIcon className="h-4 w-4" />}
                          label={t("mobile.viewDetail")}
                          onClick={() => toggleView(transaction, actionKey)}
                        />
                        <MobileRowMenuAction
                          icon={<EditIcon className="h-4 w-4" />}
                          label={tc("edit")}
                          onClick={() => {
                            setActiveTransactionActionId(null);
                            onEditTransaction(transaction);
                          }}
                        />
                        <MobileRowMenuAction
                          destructive
                          icon={<DeleteIcon className="h-4 w-4" />}
                          label={tc("delete")}
                          onClick={() => {
                            setActiveTransactionActionId(null);
                            onDeleteTransaction(transaction);
                          }}
                        />
                      </div>
                    </>
                  ) : null}

                  {viewTxKey === actionKey ? (
                    <div className="mt-2 border-t border-[#222b39] pt-3">
                      <InlineTransactionDetail
                        details={viewDetail}
                        error={viewError}
                        loading={viewLoading}
                        logoUrl={asset.logoUrl}
                        transaction={transaction}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ActionPanelButton({
  accent,
  label,
  onClick,
}: {
  accent: "emerald" | "rose" | "blue";
  label: string;
  onClick: () => void;
}) {
  const palette =
    accent === "emerald"
      ? "bg-[#173726] text-[#31dd97] hover:bg-[#1d4430]"
      : accent === "rose"
        ? "bg-[#371b22] text-[#ff7b8d] hover:bg-[#432129]"
        : "bg-[#16213e] text-[#82a4ff] hover:bg-[#1b2a4e]";

  return (
    <button
      className={`h-10 rounded-[0.875rem] px-3 text-[0.8125rem] font-semibold transition ${palette}`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}


function resolveTransactionName(symbol: string, apiName?: string | null): string {
  if (apiName) return apiName;
  return getAssetDisplayName(symbol);
}

// Currency the row was executed in — taken STRICTLY from the backend's stored
// `currency`. Returns null when the transaction has no currency recorded: we do
// NOT guess one from the symbol, so the label always reflects real data.
function resolveTransactionCurrency(currency: string | null | undefined): CurrencyCode | null {
  const normalized = currency?.trim().toUpperCase();
  if (normalized === "MXN" || normalized === "USD") return normalized;
  return null;
}

// Money formatter that appends the currency code next to the amount, mirroring
// the broker receipt ("$41.56 USD", "$1,554.49 MXN"). The code is shown only
// when the row actually has a stored currency; with none, the amount renders
// without a fabricated label.
function formatMoneyByCurrency(value: string | number, currency: CurrencyCode | null): string {
  const amount = typeof value === "string" ? Number(value) : value;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  return currency ? `$${formatted} ${currency}` : `$${formatted}`;
}

function normalizeTransactionAssetType(assetType: string) {
  const normalized = assetType.toUpperCase();
  if (normalized === "STOCKS") return "STOCK";
  return normalized;
}

function normalizeTransferType(transferType?: string | null): InitialTransactionDraft["transferType"] | undefined {
  if (!transferType) return undefined;
  const normalized = transferType.toUpperCase();
  if (normalized === "TRANSFER_OUT") return "TRANSFER_OUT";
  if (normalized === "TRANSFER_IN") return "TRANSFER_IN";
  return undefined;
}


function resolveSummaryValue(
  details: TransactionDetailsResponse | null,
  transaction: TransactionResponse,
  type: TransactionFilter,
) {
  if (details?.netAmount !== undefined && details.netAmount !== null) {
    return details.netAmount;
  }

  if (type === "SELL") {
    return Math.max(transaction.totalValue - transaction.fee, 0);
  }

  if (type === "BUY") {
    return transaction.totalValue + transaction.fee;
  }

  return transaction.totalValue;
}


function formatSignedQuantity(value: number, symbol: string) {
  const prefix = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${prefix}${formatQuantity(Math.abs(value))} ${symbol.toUpperCase()}`;
}

function ArrowIcon({ className, direction }: { className?: string; direction: "up" | "down" }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      {direction === "up" ? (
        <path d="M12 19V5m0 0-5 5m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.1" />
      ) : (
        <path d="M12 5v14m0 0 5-5m-5 5-5-5" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.1" />
      )}
    </svg>
  );
}

function TransferIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path d="M7 7h10m0 0-3-3m3 3-3 3M17 17H7m0 0 3-3m-3 3 3 3" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

function EditIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path d="m16.862 3.487 3.651 3.651M7.5 18.75l4.118-.588a2 2 0 0 0 1.06-.554l8.29-8.29a2.581 2.581 0 0 0-3.65-3.65l-8.29 8.29a2 2 0 0 0-.555 1.06L7.5 18.75Z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
    </svg>
  );
}

function DeleteIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path d="M4.5 7.5h15M9.5 3.75h5a1 1 0 0 1 1 1V7.5h-7V4.75a1 1 0 0 1 1-1ZM8 10.5v6.75M12 10.5v6.75M16 10.5v6.75M6.75 7.5h10.5v11.25a1.5 1.5 0 0 1-1.5 1.5h-7.5a1.5 1.5 0 0 1-1.5-1.5V7.5Z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
    </svg>
  );
}

function MoreActionsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <circle cx="6.5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="17.5" cy="12" r="1.75" />
    </svg>
  );
}

function EyeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="2.75" strokeWidth="1.7" />
    </svg>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path d="M12 5.5v13M5.5 12h13" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function DeleteTransactionDialog({
  error,
  isDeleting,
  isOpen,
  onClose,
  onConfirm,
  transaction,
}: {
  error: string | null;
  isDeleting: boolean;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  transaction: TransactionResponse | null;
}) {
  const t = useTranslations("transactions.delete");
  const tc = useTranslations("common");
  const format = useFormatter();
  if (!isOpen || !transaction) return null;

  return (
    <Modal
      onClose={onClose}
      overlayClassName="bg-[#0b1020]/78 backdrop-blur-[6px]"
      panelClassName="max-w-[360px] rounded-2xl border border-[#2a3344] bg-[#101317] px-4 py-4 text-white shadow-none ring-0 md:max-w-[430px] md:rounded-[1.35rem] md:px-6 md:py-6 md:shadow-[0_40px_120px_rgba(0,0,0,0.52)]"
    >
      <div className="space-y-4 md:space-y-5 md:pt-4">
        <div className="flex items-start gap-3 pr-8">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#ea3943]/25 bg-[#2a1218] text-[#ff5c68] md:mx-auto md:h-12 md:w-12 md:rounded-full md:bg-[#ea3943]/16">
            <WarningIcon className="h-4 w-4 md:h-7 md:w-7" />
          </div>

          <div className="min-w-0 md:hidden">
            <h3 className="text-[1rem] font-semibold text-white">{t("title")}</h3>
            <p className="mt-1 text-[0.8125rem] leading-5 text-[#9aa6bb]">
              {t("body", { symbol: transaction.assetSymbol.toUpperCase() })}
            </p>
          </div>
        </div>

        <div className="space-y-2 text-left md:text-center">
          <h3 className="hidden text-[1.05rem] font-semibold tracking-[-0.02em] text-white md:block">{t("title")}</h3>
          <p className="hidden text-[0.88rem] leading-6 text-[#b3bdd1] md:block">
            {t("confirm", { symbol: transaction.assetSymbol.toUpperCase() })}
          </p>
          <p className="rounded-xl border border-[#202838] bg-[#151a23] px-3 py-2 text-[0.75rem] text-[#8d99ad] md:border-0 md:bg-transparent md:px-0 md:py-0 md:text-[0.76rem]">
            {format.dateTime(new Date(transaction.transactionDate), { dateStyle: "short", timeStyle: "medium" })}
          </p>
        </div>

        {error ? (
          <div className="rounded-xl border border-[#ea3943]/25 bg-[#ea3943]/10 px-3 py-2 text-[0.8125rem] text-[#ffb0b4] md:rounded-[0.95rem] md:px-4 md:py-3 md:text-[0.82rem]">
            {error}
          </div>
        ) : null}

        <div className="grid gap-2 md:space-y-3">
          <button
            className="h-10 w-full rounded-[0.875rem] bg-[#c73542] px-4 text-[0.875rem] font-semibold text-white transition hover:bg-[#df4552] disabled:cursor-not-allowed disabled:opacity-55 md:h-auto md:rounded-[0.9rem] md:py-3 md:text-[0.95rem]"
            disabled={isDeleting}
            onClick={onConfirm}
            type="button"
          >
            {isDeleting ? t("removing") : t("remove")}
          </button>
          <button
            className="h-10 w-full rounded-[0.875rem] border border-[#273142] bg-[#171d28] px-4 text-[0.875rem] font-semibold text-[#dce4f2] transition hover:bg-[#20283a] disabled:cursor-not-allowed disabled:opacity-55 md:h-auto md:rounded-[0.9rem] md:border-0 md:bg-[#353b4d] md:py-3 md:text-[0.95rem] md:text-white md:hover:bg-[#40485c]"
            disabled={isDeleting}
            onClick={onClose}
            type="button"
          >
            {tc("cancel")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// S1 detail (View): rendered inline beneath a transaction row (desktop) or a
// movement (mobile panel). Two columns — key facts on the left, friction /
// summary on the right. Read-only; replaces the old TransactionDetailsDialog.
function InlineTransactionDetail({
  details,
  error,
  loading,
  logoUrl,
  transaction,
}: {
  details: TransactionDetailsResponse | null;
  error: string | null;
  loading: boolean;
  logoUrl: string | null;
  transaction: TransactionResponse;
}) {
  const t = useTranslations("transactions.detail");
  const tType = useTranslations("txType");
  const format = useFormatter();
  const assetSymbol = (details?.assetSymbol ?? transaction.assetSymbol).toUpperCase();
  const detailCurrency = resolveTransactionCurrency(transaction.currency);
  const assetType = details?.assetType ?? transaction.assetType;
  const transactionType = details?.transactionType ?? transaction.transactionType;
  const normalizedType = normalizeTransactionType(transactionType);
  const transactionDate = details?.transactionDate ?? transaction.transactionDate;
  const quantity = details?.quantity ?? transaction.quantity;
  const pricePerUnit = details?.pricePerUnit ?? transaction.pricePerUnit;
  const fee = details?.fee ?? transaction.fee;
  const notes = details?.notes?.trim() ? details.notes : transaction.notes?.trim() ? transaction.notes : "--";
  const summaryValue = resolveSummaryValue(details, transaction, normalizedType);
  // Gross amount = price × qty WITHOUT fees (the principal, not the cost basis).
  const grossAmount = details?.grossAmount ?? transaction.totalValue;
  // With a friction breakdown the card already itemizes gross + fees, so the
  // summary keeps only the "Total invertido" headline; manual entries show all.
  const hasBreakdown = Boolean(details?.frictionBreakdown);

  // ADR-0011: for stock/ETF buys & sells, ask the backend whether a split sits
  // between the trade date and today and, if so, render the post-split
  // equivalence overlay. Read-only; the ledger row stays raw. Inputs are fixed
  // (from the stored tx) so no debounce is needed.
  const splitEligible =
    (normalizeTransactionAssetType(assetType) === "STOCK" ||
      normalizeTransactionAssetType(assetType) === "ETF") &&
    (normalizedType === "BUY" || normalizedType === "SELL") &&
    quantity > 0 &&
    pricePerUnit > 0;
  const { data: splitPreview } = useSplitPreview({
    symbol: details?.assetSymbol ?? transaction.assetSymbol,
    transactionDate,
    quantity,
    pricePerUnit,
    enabled: splitEligible,
    debounceMs: 0,
  });

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <span className="rounded-full border border-[#3861fb]/35 bg-[#3861fb]/[0.12] px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-[0.12em] text-[#4f74ff]">
          {t("badge")}
        </span>
        <span className="text-[0.84rem] font-semibold text-white">{resolveTransactionName(transaction.assetSymbol, transaction.assetName)}</span>
        <span className="text-[0.74rem] text-[#7f8aa3]">{assetSymbol}</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#3861fb] border-t-transparent" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
          <div>
            <DetailRow label={t("type")} value={tType(txTypeKey(normalizedType))} />
            <DetailRow label={t("tradeDate")} value={tradeDateLabel(transaction)} />
            {transaction.createdAt ? <DetailRow label={t("registeredAt")} value={formatRegisteredAt(transaction.createdAt, format)} /> : null}
            <DetailRow
              label={normalizeTransactionAssetType(assetType) === "STOCK" ? t("pricePerShare") : t("pricePerUnit")}
              value={pricePerUnit > 0 ? formatMoneyByCurrency(pricePerUnit, detailCurrency) : "--"}
            />
            <DetailRow
              label={t("quantity")}
              value={(
                <span className="inline-flex items-center gap-2 font-semibold text-white">
                  <AssetAvatar assetType={assetType} logoUrl={logoUrl} symbol={assetSymbol} />
                  <span>{formatQuantity(quantity)} {assetSymbol}</span>
                </span>
              )}
            />
            <DetailRow label={t("notes")} multiline value={notes} />
          </div>

          <div>
            {normalizedType === "TRANSFER" ? (
              <DetailRow label={t("transferred")} value={`${formatQuantity(quantity)} ${assetSymbol}`} />
            ) : (
              <>
                {!hasBreakdown ? (
                  <>
                    <DetailRow label={t("fees")} value={fee > 0 ? formatFeeCurrency(fee, details?.feeCurrency ?? "USD") : "--"} />
                    <DetailRow
                      label={normalizedType === "SELL" ? t("grossReceived") : t("gross")}
                      value={formatMoneyByCurrency(grossAmount, detailCurrency)}
                    />
                  </>
                ) : null}
                <DetailRow
                  label={normalizedType === "SELL" ? t("netReceived") : t("totalInvested")}
                  value={formatMoneyByCurrency(summaryValue, detailCurrency)}
                  highlight
                />
              </>
            )}

            {details?.frictionBreakdown ? (
              <FrictionBreakdownCard
                breakdown={details.frictionBreakdown}
                feeCurrency={details.feeCurrency}
                transactionType={transactionType}
                executionUnitPrice={details.pricePerUnit}
              />
            ) : null}

            {splitPreview ? (
              <SplitAdjustmentCard preview={splitPreview} currency={detailCurrency ?? "USD"} />
            ) : null}
          </div>
        </div>
      )}

      {error ? (
        <div className="mt-4 rounded-[0.95rem] border border-[#ea3943]/30 bg-[#ea3943]/10 px-4 py-3 text-[0.82rem] text-[#ffb0b4]">
          {error}
        </div>
      ) : null}
    </div>
  );
}

function DetailRow({
  label,
  multiline = false,
  highlight = false,
  value,
}: {
  label: string;
  multiline?: boolean;
  highlight?: boolean;
  value: React.ReactNode;
}) {
  return (
    <div className={`border-b border-[#1a1f29] py-4 last:border-b-0 ${multiline ? "space-y-2" : "flex items-center justify-between gap-4"}`}>
      <span className={`text-[0.82rem] font-semibold ${highlight ? "text-[#c4cede]" : "text-[#8a94a6]"}`}>{label}</span>
      <div className={`${multiline ? "" : "text-right"} text-[0.95rem] font-semibold ${highlight ? "text-white" : "text-[#b8c0ce]"}`}>{value}</div>
    </div>
  );
}

function MiniSparkline({ positive }: { positive: boolean }) {
  const color = positive ? "#10b981" : "#fb7185";
  const gradId = positive ? "ms-up" : "ms-dn";
  const linePoints = positive
    ? "0,13 8,9 16,7 24,4 32,1"
    : "0,1 8,4 16,7 24,9 32,13";
  const fillPoints = positive
    ? "0,13 8,9 16,7 24,4 32,1 32,14 0,14"
    : "0,1 8,4 16,7 24,9 32,13 32,14 0,14";

  return (
    <svg className="h-[14px] w-8 shrink-0" viewBox="0 0 32 14" fill="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={fillPoints} fill={`url(#${gradId})`} />
      <polyline
        points={linePoints}
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

function WarningIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24">
      <path d="M12 3.75 21 19.5a1.2 1.2 0 0 1-1.05 1.8H4.05A1.2 1.2 0 0 1 3 19.5L12 3.75Z" fill="currentColor" opacity="0.18" />
      <path d="M12 8.25v5.25M12 17.25h.008" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
      <path d="M12 3.75 21 19.5a1.2 1.2 0 0 1-1.05 1.8H4.05A1.2 1.2 0 0 1 3 19.5L12 3.75Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.6" />
    </svg>
  );
}
