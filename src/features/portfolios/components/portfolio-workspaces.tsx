"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { ApiError } from "@/lib/api/problem-details";
import { moveInOrder, usePortfolioMutations } from "../api/use-portfolios";
import { ActivePortfolioProvider, useActivePortfolio } from "../context/active-portfolio";
import { MAX_PORTFOLIOS, OVERVIEW, sortPortfolios } from "../model/portfolio.rules";
import { PORTFOLIO_ERROR_CODES, type Portfolio, type PortfolioScope } from "../model/portfolio.types";
import { MenuButton, MenuItem, ToastRegion, WorkspaceDialog, useToasts, type ToastInput } from "./a11y-primitives";
import { OverviewAvatar, PortfolioAvatar } from "./portfolio-avatar";
import { CreatePortfolioDialog, DeletePortfolioDialog, EditPortfolioDialog } from "./portfolio-dialogs";
import { PortfolioNav } from "./portfolio-nav";

type Notify = (toast: ToastInput) => void;
const NotifyContext = createContext<{ notify: Notify; removedIds: Set<string> } | null>(null);

/**
 * Root of the workspace manager on a page (ADR-0052 F2). Owns the toasts and
 * the active-portfolio context; use `usePortfolioWorkspaceUi()` inside it to
 * place the sidebar, the header and the dialogs in the page's own layout.
 */
export function PortfolioWorkspacesRoot({ children }: { children: ReactNode }) {
  const t = useTranslations("portfolioWorkspaces.toasts");
  const { items, show, dismiss } = useToasts();
  // Ids the user just deleted: their URL going stale is expected, not a broken link.
  const [removedIds] = useState(() => new Set<string>());
  const notifyValue = useMemo(() => ({ notify: show, removedIds }), [show, removedIds]);
  const onInvalidScope = useCallback(
    (id: string) => {
      // The delete flow already moved the context (R4); its URL just has not landed yet.
      if (removedIds.has(id)) return true;
      show({ text: t("invalidScope"), tone: "error" });
      return false;
    },
    [removedIds, show, t],
  );
  return (
    <NotifyContext.Provider value={notifyValue}>
      <ActivePortfolioProvider onInvalidScope={onInvalidScope}>{children}</ActivePortfolioProvider>
      <ToastRegion items={items} onDismiss={dismiss} />
    </NotifyContext.Provider>
  );
}

type Dialog =
  | { kind: "create" }
  | { kind: "edit"; portfolio: Portfolio }
  | { kind: "delete"; portfolio: Portfolio }
  | { kind: "switch" }
  | null;

export function usePortfolioWorkspaceUi({ overviewValueLabel }: { overviewValueLabel: string }) {
  const t = useTranslations("portfolioWorkspaces");
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error("usePortfolioWorkspaceUi must be used inside <PortfolioWorkspacesRoot>");
  const { notify, removedIds } = ctx;
  const { scope, portfolio: active, portfolios, status, refetch, setScope } = useActivePortfolio();
  const mutations = usePortfolioMutations();
  const [dialog, setDialog] = useState<Dialog>(null);
  const failed = useCallback(() => notify({ text: t("toasts.genericError"), tone: "error" }), [notify, t]);

  const select = useCallback(
    (next: PortfolioScope) => {
      setScope(next);
      setDialog((d) => (d?.kind === "switch" ? null : d));
    },
    [setScope],
  );

  const actions = {
    create: () => setDialog({ kind: "create" }),
    edit: (portfolio: Portfolio) => setDialog({ kind: "edit", portfolio }),
    askDelete: (portfolio: Portfolio) => setDialog({ kind: "delete", portfolio }),
    move: (id: string, direction: -1 | 1) => mutations.reorder.mutate(moveInOrder(portfolios, id, direction), { onError: failed }),
    setDefault: (portfolio: Portfolio) =>
      mutations.setDefault.mutate(portfolio.id, {
        onSuccess: () => notify({ text: t("toasts.defaultSet", { name: portfolio.name }) }),
        onError: failed,
      }),
    toggleOverview: (portfolio: Portfolio) =>
      mutations.update.mutate(
        { id: portfolio.id, body: { includeInOverview: !portfolio.includeInOverview } },
        {
          onSuccess: () =>
            notify({ text: t(portfolio.includeInOverview ? "toasts.excluded" : "toasts.included", { name: portfolio.name }) }),
          onError: failed,
        },
      ),
  };

  async function confirmDelete(victim: Portfolio) {
    setDialog(null);
    const wasActive = active?.id === victim.id;
    const rest = sortPortfolios(portfolios.filter((p) => p.id !== victim.id));
    removedIds.add(victim.id);
    if (wasActive) {
      // R4: the context moves to the (new) default before the row disappears.
      const nextDefault = victim.isDefault ? rest[0] : rest.find((p) => p.isDefault);
      setScope(nextDefault ? { portfolioId: nextDefault.id } : OVERVIEW);
    }
    try {
      await mutations.remove.mutateAsync(victim.id);
    } catch {
      removedIds.delete(victim.id);
      failed();
      return;
    }
    notify({
      text: t("toasts.deleted", { name: victim.name }),
      action: {
        label: t("toasts.undo"),
        run: async () => {
          try {
            await mutations.restore.mutateAsync(victim.id);
            removedIds.delete(victim.id);
            if (wasActive) setScope({ portfolioId: victim.id });
            notify({ text: t("toasts.restored", { name: victim.name }) });
          } catch (error) {
            const code = error instanceof ApiError ? error.problem?.errorCode : undefined;
            notify({
              tone: "error",
              text:
                code === PORTFOLIO_ERROR_CODES.nameTaken
                  ? t("toasts.restoreNameTaken", { name: victim.name })
                  : code === PORTFOLIO_ERROR_CODES.limitReached
                    ? t("toasts.restoreLimit", { max: MAX_PORTFOLIOS })
                    : t("toasts.genericError"),
            });
          }
        },
      },
    });
  }

  const navProps = {
    portfolios,
    scope,
    status,
    overviewValueLabel,
    onSelect: select,
    onRetry: refetch,
    onCreate: actions.create,
    onMove: actions.move,
    onEdit: actions.edit,
    onDelete: actions.askDelete,
  };

  const nav = <PortfolioNav {...navProps} />;

  const header = (
    <PortfolioScopeHeader
      active={active}
      onDelete={actions.askDelete}
      onEdit={actions.edit}
      onOpenSwitcher={() => setDialog({ kind: "switch" })}
      onSetDefault={actions.setDefault}
      onToggleOverview={actions.toggleOverview}
      overviewValueLabel={overviewValueLabel}
      portfolios={portfolios}
    />
  );

  const overlays = (
    <>
      {dialog?.kind === "switch" ? (
        <WorkspaceDialog onClose={() => setDialog(null)} testId="portfolio-switcher" title={t("switcher.title")}>
          <PortfolioNav {...navProps} onCreate={() => setDialog({ kind: "create" })} />
        </WorkspaceDialog>
      ) : null}
      {dialog?.kind === "create" ? (
        <CreatePortfolioDialog
          onClose={() => setDialog(null)}
          onCreate={async (values, idempotencyKey) => {
            const created = await mutations.create.mutateAsync({ body: values, idempotencyKey });
            setDialog(null);
            setScope({ portfolioId: created.id });
            notify({ text: t("toasts.created", { name: created.name }) });
          }}
          portfolios={portfolios}
        />
      ) : null}
      {dialog?.kind === "edit" ? (
        <EditPortfolioDialog
          onClose={() => setDialog(null)}
          onSave={async (values) => {
            await mutations.update.mutateAsync({ id: dialog.portfolio.id, body: values });
            setDialog(null);
            notify({ text: t("toasts.saved") });
          }}
          portfolio={dialog.portfolio}
          portfolios={portfolios}
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <DeletePortfolioDialog onClose={() => setDialog(null)} onConfirm={() => void confirmDelete(dialog.portfolio)} portfolio={dialog.portfolio} />
      ) : null}
    </>
  );

  return { nav, header, overlays, scope, active };
}

/** Render-prop form of `usePortfolioWorkspaceUi`, so a page can mount it conditionally (behind the flag). */
export function PortfolioWorkspaceSlots({
  overviewValueLabel,
  children,
}: {
  overviewValueLabel: string;
  children: (slots: { nav: ReactNode; header: ReactNode; overlays: ReactNode }) => ReactNode;
}) {
  const { nav, header, overlays } = usePortfolioWorkspaceUi({ overviewValueLabel });
  return <>{children({ nav, header, overlays })}</>;
}

/** Active context header: who is active, its state, the ⋯ actions and (below md) the switcher. */
function PortfolioScopeHeader({
  active,
  portfolios,
  overviewValueLabel,
  onOpenSwitcher,
  onEdit,
  onSetDefault,
  onToggleOverview,
  onDelete,
}: {
  active: Portfolio | null;
  portfolios: Portfolio[];
  overviewValueLabel: string;
  onOpenSwitcher: () => void;
  onEdit: (p: Portfolio) => void;
  onSetDefault: (p: Portfolio) => void;
  onToggleOverview: (p: Portfolio) => void;
  onDelete: (p: Portfolio) => void;
}) {
  const t = useTranslations("portfolioWorkspaces");
  const name = active?.name ?? t("nav.overview");
  const included = portfolios.filter((p) => p.includeInOverview).length;

  return (
    <section className="space-y-2 max-sm:px-3 max-sm:pt-3" data-testid="portfolio-scope-header">
      {/* Below md the sidebar is hidden: the active portfolio becomes a switcher (ADR-0052 §4.1). */}
      <button
        aria-haspopup="dialog"
        className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-[#262d3d] bg-[#111317] px-3 py-2 text-left md:hidden"
        data-testid="portfolio-switcher-button"
        onClick={onOpenSwitcher}
        type="button"
      >
        {active ? <PortfolioAvatar portfolio={active} size={32} /> : <OverviewAvatar size={32} />}
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-[#9aa6b6]">{t("switcher.label")}</span>
          <span className="block truncate text-sm font-semibold text-white">{name}</span>
        </span>
        <ChevronDown aria-hidden="true" className="h-[18px] w-[18px] text-[#9aa6b6]" />
      </button>

      <div className="hidden items-center gap-3 md:flex">
        {active ? <PortfolioAvatar portfolio={active} size={40} /> : <OverviewAvatar size={40} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold text-white" data-testid="portfolio-scope-name">{name}</h2>
            {active?.isDefault ? <Pill>{t("nav.defaultBadge")}</Pill> : null}
            {active && !active.includeInOverview ? <Pill>{t("nav.excluded")}</Pill> : null}
          </div>
          {!active ? (
            <p className="text-xs text-[#9aa6b6]">
              {overviewValueLabel} · {t("scope.consolidated", { included, total: portfolios.length })}
            </p>
          ) : null}
        </div>
        {active ? (
          <MenuButton
            label={t("actions.more")}
            testId="portfolio-scope-actions"
            trigger={<MoreHorizontal aria-hidden="true" className="h-[18px] w-[18px]" />}
            triggerClassName="grid h-11 w-11 place-items-center rounded-xl border border-[#5b6575] text-[#9aa6b6] hover:bg-[#1b2028] hover:text-white"
          >
            {(close) => (
              <>
                <MenuItem onSelect={() => { close(); onEdit(active); }}>{t("actions.edit")}</MenuItem>
                <MenuItem disabled={active.isDefault} onSelect={() => { close(); onSetDefault(active); }} reason={t("reasons.alreadyDefault")}>
                  {t("actions.setDefault")}
                </MenuItem>
                <MenuItem onSelect={() => { close(); onToggleOverview(active); }}>
                  {active.includeInOverview ? t("actions.excludeFromOverview") : t("actions.includeInOverview")}
                </MenuItem>
                <MenuItem danger disabled={portfolios.length <= 1} onSelect={() => { close(); onDelete(active); }} reason={t("reasons.lastPortfolio")}>
                  {t("actions.delete")}
                </MenuItem>
              </>
            )}
          </MenuButton>
        ) : null}
      </div>

      {active ? (
        <p className="rounded-xl border border-[#262d3d] bg-[#111317] px-3 py-2 text-xs leading-5 text-[#9aa6b6]" data-testid="portfolio-scope-pending">
          {t("scope.pendingNotice")}
        </p>
      ) : null}
    </section>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-[#1b2028] px-2 py-0.5 text-xs font-semibold text-[#d7dfeb]">{children}</span>;
}
