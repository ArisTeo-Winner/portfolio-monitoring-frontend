"use client";

import { useTranslations } from "next-intl";
import { useUnreadCount } from "@/features/notifications/hooks/use-notifications";

// The unread badge that overlays the shell's bell icon. Renders nothing when
// there are no unread notifications; shows "99+" once the backend-capped count
// reaches 99 (contract). Purely presentational over the shared count store, so
// the desktop and mobile bells stay in sync from one poll loop.
export function NotificationBadge() {
  const t = useTranslations("notifications");
  const { unread, loaded } = useUnreadCount();

  if (!loaded || unread <= 0) return null;

  const label = unread >= 99 ? "99+" : String(unread);

  return (
    <span
      aria-label={t("unreadCount", { count: String(unread) })}
      className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[#09090b] bg-emerald-500 px-1 text-[10px] font-bold leading-none text-[#04120c]"
      data-testid="notification-unread-badge"
    >
      {label}
    </span>
  );
}
