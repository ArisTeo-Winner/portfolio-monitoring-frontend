"use client";

import { useLocale, useTranslations } from "next-intl";
import { BellOff } from "lucide-react";
import type { MockLocale } from "@/features/notifications/api/notifications.mock";
import { useNotificationList } from "@/features/notifications/hooks/use-notifications";
import { NotificationRow } from "@/features/notifications/components/NotificationRow";

// Shared list body for both the desktop popover and the mobile sheet. `open`
// drives the lazy first fetch; `onNavigate` lets the shell close the dropdown
// when a row's "View asset" link is followed.
export function NotificationPanel({
  open,
  onNavigate,
}: {
  open: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations("notifications");
  const locale = useLocale() as MockLocale;
  const { items, status, hasMore, markAllRead, markOneRead, loadMore } = useNotificationList(
    locale,
    open,
  );

  const hasUnread = items.some((n) => !n.readAt);
  const isInitialLoading = status === "loading" || (status === "idle" && open);

  return (
    <div data-testid="notification-panel">
      <div className="flex items-center justify-between border-b border-zinc-800/60 px-4 py-3">
        <h4 className="text-sm font-bold text-zinc-50">{t("title")}</h4>
        <button
          className="text-xs font-medium text-emerald-500 transition hover:text-emerald-400 disabled:cursor-not-allowed disabled:text-zinc-600"
          disabled={!hasUnread}
          onClick={() => void markAllRead()}
          type="button"
        >
          {t("markAllRead")}
        </button>
      </div>

      <div className="max-h-[22rem] space-y-2 overflow-y-auto px-3 py-3">
        {isInitialLoading ? (
          <NotificationSkeleton />
        ) : status === "error" ? (
          <p className="px-1 py-6 text-center text-xs text-rose-400" role="alert">
            {t("error")}
          </p>
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            {items.map((n) => (
              <NotificationRow
                key={n.id}
                notification={n}
                onActivate={(id) => void markOneRead(id)}
                onNavigate={onNavigate}
              />
            ))}
            {hasMore ? (
              <button
                className="w-full rounded-lg py-2 text-xs font-medium text-zinc-400 transition hover:bg-zinc-800/50 hover:text-zinc-200 disabled:text-zinc-600"
                disabled={status === "loadingMore"}
                onClick={() => void loadMore()}
                type="button"
              >
                {status === "loadingMore" ? t("loading") : t("loadMore")}
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  const t = useTranslations("notifications");
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <div className="rounded-full border border-zinc-800 bg-zinc-900 p-2.5">
        <BellOff className="h-5 w-5 text-zinc-500" />
      </div>
      <p className="text-sm font-medium text-zinc-300">{t("empty")}</p>
      <p className="text-xs text-zinc-500">{t("emptyHint")}</p>
    </div>
  );
}

function NotificationSkeleton() {
  return (
    <div className="space-y-2" data-testid="notification-skeleton">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-3 rounded-xl border border-zinc-800/40 bg-[#121214] px-3 py-2.5">
          <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-zinc-800" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3 w-2/3 animate-pulse rounded bg-zinc-800" />
            <div className="h-2.5 w-full animate-pulse rounded bg-zinc-800/70" />
            <div className="h-2.5 w-1/3 animate-pulse rounded bg-zinc-800/50" />
          </div>
        </div>
      ))}
    </div>
  );
}
