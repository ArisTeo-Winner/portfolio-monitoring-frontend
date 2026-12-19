"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/problem-details";
import { moveInOrder, usePortfolioMutations } from "../api/use-portfolios";
import { ActivePortfolioProvider, useActivePortfolio } from "../context/active-portfolio";
import { MAX_PORTFOLIOS, OVERVIEW, SCOPE_PARAM, serializeScope, sortPortfolios, suggestColorToken, type PortfolioFormValues } from "../model/portfolio.rules";
import { PORTFOLIO_ERROR_CODES, type Portfolio, type PortfolioScope } from "../model/portfolio.types";
import { MenuButton, MenuItem, MenuSeparator, MenuSwitchItem, ToastRegion, WorkspaceDialog, useToasts, type ToastInput } from "./a11y-primitives";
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

export function usePortfolioWorkspaceUi({
  overviewValueLabel,
  listHref,
}: {
  overviewValueLabel: string;
  /**
   * On a page inside a portfolio (a holding's detail), choosing another context
   * goes back to that context's list at this href, as on CoinMarketCap, instead
   * of re-scoping the page in place.
   */
  listHref?: string;
}) {
  const t = useTranslations("portfolioWorkspaces");
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error("usePortfolioWorkspaceUi must be used inside <PortfolioWorkspacesRoot>");
  const { notify, removedIds } = ctx;
  const { scope, portfolio: active, portfolios, status, refetch, setScope } = useActivePortfolio();
  const mutations = usePortfolioMutations();
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const goTo = useCallback(
    (next: PortfolioScope) => {
      if (listHref) router.push(`${listHref}?${SCOPE_PARAM}=${encodeURIComponent(serializeScope(next))}`);
      else setScope(next);
    },
    [listHref, router, setScope],
  );
  const failed = useCallback(() => notify({ text: t("toasts.genericError"), tone: "error" }), [notify, t]);

  const select = useCallback(
    (next: PortfolioScope) => {
      goTo(next);
      setDialog((d) => (d?.kind === "switch" ? null : d));
    },
    [goTo],
  );

  // A new user has no portfolios (no default is auto-created). A transaction or
  // an import needs one first (backend 400 PORTFOLIO_REQUIRED), so the onboarding
  // "add" / "import" cards create the first portfolio here, with the localized
  // default name, then activate it. Returns the (new or existing) default.
  const ensureFirstPortfolio = useCallback(async (): Promise<{ id: string; name: string } | null> => {
    const existing = portfolios.find((p) => p.isDefault) ?? portfolios[0];
    if (existing) return { id: existing.id, name: existing.name };
    const body: PortfolioFormValues = {
      name: t("onboarding.defaultName"),
      icon: { type: "GENERATED" },
      colorToken: suggestColorToken(portfolios),
    };
    try {
      const created = await mutations.create.mutateAsync({ body, idempotencyKey: crypto.randomUUID() });
      goTo({ portfolioId: created.id });
      return { id: created.id, name: created.name };
    } catch {
      failed();
      return null;
    }
  }, [portfolios, mutations.create, goTo, failed, t]);

  const isEmpty = status === "ready" && portfolios.length === 0;

  const actions = {
    create: () => setDialog({ kind: "create" }),
    edit: (portfolio: Portfolio) => setDialog({ kind: "edit", portfolio }),
    askDelete: (portfolio: Portfolio) => setDialog({ kind: "delete", portfolio }),
    move: (id: string, direction: -1 | 1) => mutations.reorder.mutate(moveInOrder(portfolios, id, direction), { onError: failed }),
    // Switches in the ⋯ menu: the switch itself shows the result, so only failures get a toast.
    setDefault: (portfolio: Portfolio) => mutations.setDefault.mutate(portfolio.id, { onError: failed }),
    toggleOverview: (portfolio: Portfolio) =>
      mutations.update.mutate({ id: portfolio.id, body: { includeInOverview: !portfolio.includeInOverview } }, { onError: failed }),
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
            goTo({ portfolioId: created.id });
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

  // Below md the sidebar is hidden: pages inside a portfolio show only the switcher.
  const switcher = <ScopeSwitcherButton active={active} onOpen={() => setDialog({ kind: "switch" })} />;

  return { nav, header, switcher, overlays, scope, active, isEmpty, ensureFirstPortfolio, onCreateEmpty: actions.create };
}

/** Render-prop form of `usePortfolioWorkspaceUi`, so a page can mount it conditionally (behind the flag). */
export function PortfolioWorkspaceSlots({
  overviewValueLabel,
  listHref,
  children,
}: {
  overviewValueLabel: string;
  listHref?: string;
  children: (slots: {
    nav: ReactNode;
    header: ReactNode;
    switcher: ReactNode;
    overlays: ReactNode;
    isEmpty: boolean;
    ensureFirstPortfolio: () => Promise<{ id: string; name: string } | null>;
    onCreateEmpty: () => void;
  }) => ReactNode;
}) {
  const { nav, header, switcher, overlays, isEmpty, ensureFirstPortfolio, onCreateEmpty } = usePortfolioWorkspaceUi({
    overviewValueLabel,
    listHref,
  });
  return <>{children({ nav, header, switcher, overlays, isEmpty, ensureFirstPortfolio, onCreateEmpty })}</>;
}

/** The active context as a button that opens the switcher; shown below md only. */
export function ScopeSwitcherButton({ active, onOpen }: { active: Portfolio | null; onOpen: () => void }) {
  const t = useTranslations("portfolioWorkspaces");
  return (
    <button
      aria-haspopup="dialog"
      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl border border-[#262d3d] bg-[#111317] px-3 py-2 text-left md:hidden"
      data-testid="portfolio-switcher-button"
      onClick={onOpen}
      type="button"
    >
      {active ? <PortfolioAvatar portfolio={active} size={32} /> : <OverviewAvatar size={32} />}
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-[#9aa6b6]">{t("switcher.label")}</span>
        <span className="block truncate text-sm font-semibold text-white">{active?.name ?? t("nav.overview")}</span>
      </span>
      <ChevronDown aria-hidden="true" className="h-[18px] w-[18px] text-[#9aa6b6]" />
    </button>
  );
}

/** Active context header: who is active, its state, the ⋯ actions and (below md) the switcher. */
export function PortfolioScopeHeader({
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
      <div className="flex items-center gap-2 md:gap-3">
        {/* Below md the sidebar is hidden: the active portfolio becomes a switcher (ADR-0052 §4.1). */}
        <ScopeSwitcherButton active={active} onOpen={onOpenSwitcher} />

        <div className="hidden min-w-0 flex-1 items-center gap-3 md:flex">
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
        </div>

        {/* The one place for a portfolio's actions, on every viewport (ADR-0052 §6.1). */}
        {active ? (
          <MenuButton
            label={t("actions.more")}
            testId="portfolio-scope-actions"
            trigger={<MoreHorizontal aria-hidden="true" className="h-[18px] w-[18px]" />}
            triggerClassName="grid h-11 w-11 place-items-center rounded-xl border border-[#5b6575] text-[#9aa6b6] hover:bg-[#1b2028] hover:text-white"
          >
            {(close) => (
              <>
                <MenuItem icon={<Pencil aria-hidden="true" className="h-4 w-4 text-[#9aa6b6]" />} onSelect={() => { close(); onEdit(active); }}>
                  {t("actions.edit")}
                </MenuItem>
                {portfolios.length > 1 ? (
                  <MenuItem danger icon={<Trash2 aria-hidden="true" className="h-4 w-4" />} onSelect={() => { close(); onDelete(active); }}>
                    {t("actions.delete")}
                  </MenuItem>
                ) : null}
                <MenuSeparator />
                <MenuSwitchItem checked={active.includeInOverview} onToggle={() => onToggleOverview(active)} testId="portfolio-switch-overview">
                  {t("actions.includeInOverview")}
                </MenuSwitchItem>
                <MenuSwitchItem checked={active.isDefault} locked={active.isDefault} onToggle={() => onSetDefault(active)} testId="portfolio-switch-default">
                  {t("actions.isDefault")}
                </MenuSwitchItem>
              </>
            )}
          </MenuButton>
        ) : null}
      </div>

    </section>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-[#1b2028] px-2 py-0.5 text-xs font-semibold text-[#d7dfeb]">{children}</span>;
}
