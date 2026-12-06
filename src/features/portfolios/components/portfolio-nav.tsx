"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, EyeOff, MoreVertical, Pencil, Plus, Search, Star } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { formatDisplayMoney } from "@/lib/utils/currency";
import { OVERVIEW, SEARCH_THRESHOLD } from "../model/portfolio.rules";
import type { Portfolio, PortfolioScope } from "../model/portfolio.types";
import { MenuButton, MenuItem } from "./a11y-primitives";
import { OverviewAvatar, PortfolioAvatar } from "./portfolio-avatar";

export type PortfolioNavProps = {
  portfolios: Portfolio[];
  scope: PortfolioScope;
  status: "loading" | "error" | "ready";
  overviewValueLabel: string;
  onSelect: (scope: PortfolioScope) => void;
  onRetry: () => void;
  onCreate: () => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onEdit: (portfolio: Portfolio) => void;
  onDelete: (portfolio: Portfolio) => void;
};

/**
 * ADR-0052 §4.1 / §6.1: Overview first, then the user's portfolios in their
 * order, edit mode (one 44px ⋮ per row) and "Create". ↑/↓/Home/End move focus
 * between rows (navigation-list pattern).
 */
export function PortfolioNav(props: PortfolioNavProps) {
  const t = useTranslations("portfolioWorkspaces.nav");
  const [editMode, setEditMode] = useState(false);
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const visible = normalized ? props.portfolios.filter((p) => p.name.toLocaleLowerCase().includes(normalized)) : props.portfolios;
  const activeId = props.scope === OVERVIEW ? null : props.scope.portfolioId;

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-nav-row]:not(:disabled)")];
    const i = rows.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const n = e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : Math.min(rows.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)));
    rows[n]?.focus();
    e.preventDefault();
  };

  return (
    <nav aria-label={t("label")} className="flex min-h-0 flex-col" data-testid="portfolio-nav" onKeyDown={onKeyDown}>
      <NavRow
        avatar={<OverviewAvatar />}
        disabled={editMode}
        name={t("overview")}
        onSelect={() => props.onSelect(OVERVIEW)}
        selected={activeId === null}
        sub={props.overviewValueLabel}
        testId="portfolio-nav-overview"
      />

      <div className="mt-3 flex items-center justify-between px-2 pb-1">
        <h3 className="text-[13px] font-semibold text-[#9aa6b6]">
          {t("myPortfolios")} <span className="tabular-nums">({props.portfolios.length})</span>
        </h3>
        {props.status === "ready" ? (
          <button
            aria-pressed={editMode}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-[#9aa6b6] hover:bg-[#1b2028] hover:text-white"
            data-testid="portfolio-nav-edit"
            onClick={() => setEditMode((v) => !v)}
            type="button"
          >
            {editMode ? <Check aria-hidden="true" className="h-4 w-4" /> : <Pencil aria-hidden="true" className="h-4 w-4" />}
            {editMode ? t("done") : t("edit")}
          </button>
        ) : null}
      </div>

      {props.portfolios.length > SEARCH_THRESHOLD ? (
        <label className="relative mx-1 mb-2 block">
          <span className="sr-only">{t("search")}</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aa6b6]" />
          <input
            className="h-11 w-full rounded-xl border border-[#5b6575] bg-[#0f1217] pl-9 pr-3 text-base text-white placeholder:text-[#9aa6b6] focus:border-[#17c784] focus:outline-none"
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search")}
            value={query}
          />
        </label>
      ) : null}

      {props.status === "loading" ? (
        <ul aria-busy="true" aria-label={t("loading")} className="flex flex-col gap-1 px-1">
          {[0, 1, 2].map((i) => (
            <li className="flex items-center gap-3 p-2" key={i}>
              <span className="h-9 w-9 animate-pulse rounded-[10px] bg-white/[0.06]" />
              <span className="flex-1 space-y-2">
                <span className="block h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
                <span className="block h-3 w-16 animate-pulse rounded bg-white/[0.05]" />
              </span>
            </li>
          ))}
        </ul>
      ) : props.status === "error" ? (
        <div className="mx-1 rounded-xl border border-[#262d3d] bg-[#15181e] p-3 text-sm" role="alert">
          <p className="font-semibold text-white">{t("loadError")}</p>
          <p className="mt-1 text-[#9aa6b6]">{t("overviewStillAvailable")}</p>
          <button className="mt-3 h-11 rounded-xl border border-[#5b6575] px-4 font-medium text-white hover:bg-[#1b2028]" onClick={props.onRetry} type="button">
            {t("retry")}
          </button>
        </div>
      ) : (
        <ul className="-mx-1 flex min-h-0 flex-col gap-0.5 overflow-y-auto px-1" data-testid="portfolio-nav-list">
          {visible.map((portfolio, index) => (
            <li className="flex items-center gap-1" key={portfolio.id}>
              <div className="min-w-0 flex-1">
                <NavRow
                  avatar={<PortfolioAvatar portfolio={portfolio} />}
                  disabled={editMode}
                  excluded={!portfolio.includeInOverview}
                  isDefault={portfolio.isDefault}
                  name={portfolio.name}
                  onSelect={() => props.onSelect({ portfolioId: portfolio.id })}
                  selected={portfolio.id === activeId}
                  sub={portfolio.summary ? formatDisplayMoney(portfolio.summary.marketValue, portfolio.summary.currency) : t("totalsPending")}
                  testId="portfolio-nav-item"
                />
              </div>
              {editMode ? (
                <RowActions
                  canDelete={props.portfolios.length > 1}
                  index={index}
                  last={visible.length - 1}
                  onDelete={() => props.onDelete(portfolio)}
                  onEdit={() => props.onEdit(portfolio)}
                  onMove={(direction) => props.onMove(portfolio.id, direction)}
                  portfolio={portfolio}
                  searching={!!normalized}
                />
              ) : null}
            </li>
          ))}
          {visible.length === 0 && normalized ? <li className="px-3 py-4 text-sm text-[#9aa6b6]">{t("noMatch", { query })}</li> : null}
        </ul>
      )}

      <button
        className="mt-2 flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#17c784] hover:bg-[#1b2028]"
        data-testid="portfolio-nav-create"
        onClick={props.onCreate}
        type="button"
      >
        <Plus aria-hidden="true" className="h-[18px] w-[18px]" />
        {t("create")}
      </button>
    </nav>
  );
}

function RowActions({
  portfolio,
  index,
  last,
  searching,
  canDelete,
  onMove,
  onEdit,
  onDelete,
}: {
  portfolio: Portfolio;
  index: number;
  last: number;
  searching: boolean;
  canDelete: boolean;
  onMove: (direction: -1 | 1) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("portfolioWorkspaces");
  const moveReason = (edge: boolean, edgeKey: "first" | "last") => (searching ? t("reasons.searching") : edge ? t(`reasons.${edgeKey}`) : undefined);
  return (
    <MenuButton
      label={t("nav.rowActions", { name: portfolio.name })}
      testId="portfolio-row-actions"
      trigger={<MoreVertical aria-hidden="true" className="h-[18px] w-[18px]" />}
      triggerClassName="grid h-11 w-11 place-items-center rounded-lg border border-[#5b6575] text-[#9aa6b6] hover:bg-[#1b2028] hover:text-white"
    >
      {(close) => (
        <>
          <MenuItem disabled={searching || index === 0} onSelect={() => { onMove(-1); close(); }} reason={moveReason(index === 0, "first")}>
            {t("actions.moveUp")}
          </MenuItem>
          <MenuItem disabled={searching || index === last} onSelect={() => { onMove(1); close(); }} reason={moveReason(index === last, "last")}>
            {t("actions.moveDown")}
          </MenuItem>
          <MenuItem onSelect={() => { close(); onEdit(); }}>{t("actions.edit")}</MenuItem>
          <MenuItem danger disabled={!canDelete} onSelect={() => { close(); onDelete(); }} reason={t("reasons.lastPortfolio")}>
            {t("actions.delete")}
          </MenuItem>
        </>
      )}
    </MenuButton>
  );
}

function NavRow({
  avatar,
  name,
  sub,
  selected,
  disabled,
  isDefault,
  excluded,
  onSelect,
  testId,
}: {
  avatar: ReactNode;
  name: string;
  sub: string;
  selected: boolean;
  disabled: boolean;
  isDefault?: boolean;
  excluded?: boolean;
  onSelect: () => void;
  testId: string;
}) {
  const t = useTranslations("portfolioWorkspaces.nav");
  return (
    <button
      aria-current={selected ? "page" : undefined}
      className={cn(
        "relative flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition disabled:cursor-default",
        selected ? "bg-[#151d2a]" : "hover:bg-[#13171d]",
      )}
      data-nav-row=""
      data-testid={testId}
      disabled={disabled}
      onClick={onSelect}
      type="button"
    >
      {/* The bar is the required active indicator: the background alone is under 3:1 (ADR-0052 §5.1). */}
      {selected ? <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-[3px] rounded-full bg-[#17c784]" /> : null}
      {avatar}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-white" data-testid={`${testId}-name`}>{name}</span>
          {isDefault ? (
            <span aria-label={t("defaultBadge")} className="shrink-0 text-[#e9b872]" role="img" title={t("defaultBadge")}>
              <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
            </span>
          ) : null}
          {excluded ? (
            <span aria-label={t("excluded")} className="shrink-0 text-[#9aa6b6]" role="img" title={t("excluded")}>
              <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
          ) : null}
        </span>
        <span className="block truncate text-xs tabular-nums text-[#9aa6b6]">{sub}</span>
      </span>
    </button>
  );
}
