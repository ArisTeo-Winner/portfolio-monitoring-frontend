"use client";

import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Bell, FileText, Split, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import {
  asSplitAdjustedParams,
  type Notification,
  type NotificationCategory,
} from "@/features/notifications/types/notification.types";

const CATEGORY_ICON: Record<NotificationCategory, LucideIcon> = {
  PORTFOLIO_EVENT: Bell,
  MARKET_ALERT: TrendingUp,
  FILING: FileText,
};

// Localized relative time without a dependency: Intl.RelativeTimeFormat picks the
// largest sensible unit (just now → minutes → hours → days).
function useRelativeTime() {
  const locale = useLocale();
  return (iso: string) => {
    const diffMs = Date.parse(iso) - Date.now();
    const abs = Math.abs(diffMs);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    const minute = 60_000;
    const hour = 3_600_000;
    const day = 86_400_000;
    if (abs < minute) return rtf.format(0, "minute");
    if (abs < hour) return rtf.format(Math.round(diffMs / minute), "minute");
    if (abs < day) return rtf.format(Math.round(diffMs / hour), "hour");
    return rtf.format(Math.round(diffMs / day), "day");
  };
}

export function NotificationRow({
  notification,
  onActivate,
  onNavigate,
}: {
  notification: Notification;
  onActivate: (id: string) => void;
  onNavigate?: () => void;
}) {
  const t = useTranslations("notifications");
  const relative = useRelativeTime();
  const unread = !notification.readAt;
  const split = asSplitAdjustedParams(notification);
  const Icon = split ? Split : (CATEGORY_ICON[notification.category] ?? Bell);
  const symbol = typeof notification.params.symbol === "string" ? notification.params.symbol : null;

  return (
    <div
      className={`flex gap-3 rounded-xl border px-3 py-2.5 transition ${
        unread
          ? "border-emerald-500/20 bg-emerald-500/[0.04]"
          : "border-zinc-800/40 bg-[#121214]"
      }`}
      data-testid="notification-row"
      data-unread={unread ? "true" : "false"}
    >
      <div className="mt-0.5 h-fit shrink-0 rounded-full border border-zinc-800 bg-zinc-900 p-1.5">
        <Icon className="h-4 w-4 text-emerald-500" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-zinc-50">{notification.title}</p>
          {unread ? (
            <span
              aria-label={t("unreadDot")}
              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500"
            />
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-zinc-400">{notification.body}</p>

        {split ? (
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-200">
            {split.kind === "REVERSE_SPLIT" ? t("reverseSplit") : t("split")} {split.ratioFrom}:{split.ratioTo}
          </span>
        ) : null}

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-[11px] text-zinc-500">{relative(notification.createdAt)}</p>
          {symbol ? (
            <Link
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-500 transition hover:text-emerald-400"
              href={`/portfolio/${encodeURIComponent(symbol)}`}
              onClick={() => {
                if (unread) onActivate(notification.id);
                onNavigate?.();
              }}
            >
              {t("viewAsset")}
              <ArrowRight className="h-3 w-3" />
            </Link>
          ) : unread ? (
            <button
              className="text-[11px] font-medium text-zinc-400 transition hover:text-zinc-200"
              onClick={() => onActivate(notification.id)}
              type="button"
            >
              {t("markOneRead")}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
