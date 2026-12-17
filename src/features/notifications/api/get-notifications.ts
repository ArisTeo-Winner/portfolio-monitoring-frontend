// API layer for the Notification Service (v1). Today every call delegates to the
// in-memory mock (notifications.mock.ts) because the backend endpoints are not
// live yet. When they ship, swap each body for the commented apiRequest call —
// the shapes are identical, so nothing upstream (hook, components) changes.
//
// Live endpoints (ROLE_USER, Bearer; RFC 9457 errors):
//   GET  /api/v1/me/notifications?cursor=&limit=&unreadOnly=&category=
//   GET  /api/v1/me/notifications/unread-count
//   POST /api/v1/me/notifications/{id}/read           204 idempotent
//   POST /api/v1/me/notifications/read-all  { upTo? }  204

import {
  mockListNotifications,
  mockMarkAllRead,
  mockMarkRead,
  mockUnreadCount,
  type MockLocale,
} from "@/features/notifications/api/notifications.mock";
import type {
  NotificationListQuery,
  NotificationPage,
  UnreadCount,
} from "@/features/notifications/types/notification.types";

// Flip to false once the backend is deployed; keep the mock for Playwright/Vitest.
export const NOTIFICATIONS_USE_MOCK = true;

export async function listNotifications(
  query: NotificationListQuery,
  locale: MockLocale,
): Promise<NotificationPage> {
  if (NOTIFICATIONS_USE_MOCK) return mockListNotifications(query, locale);
  // const search = new URLSearchParams();
  // if (query.cursor) search.set("cursor", query.cursor);
  // if (query.limit) search.set("limit", String(query.limit));
  // if (query.unreadOnly) search.set("unreadOnly", "true");
  // if (query.category) search.set("category", query.category);
  // return apiRequest<NotificationPage>(`${endpoints.notifications.list}?${search}`, { auth: true });
  throw new Error("live notifications API not wired yet");
}

export async function getUnreadCount(): Promise<UnreadCount> {
  if (NOTIFICATIONS_USE_MOCK) return mockUnreadCount();
  // return apiRequest<UnreadCount>(endpoints.notifications.unreadCount, { auth: true });
  throw new Error("live notifications API not wired yet");
}

export async function markNotificationRead(id: string): Promise<void> {
  if (NOTIFICATIONS_USE_MOCK) return mockMarkRead(id);
  // await apiRequest<void>(endpoints.notifications.read(id), { method: "POST", auth: true });
  throw new Error("live notifications API not wired yet");
}

export async function markAllNotificationsRead(upTo?: string): Promise<void> {
  if (NOTIFICATIONS_USE_MOCK) return mockMarkAllRead(upTo);
  // await apiRequest<void>(endpoints.notifications.readAll, {
  //   method: "POST", auth: true, body: upTo ? { upTo } : undefined,
  // });
  throw new Error("live notifications API not wired yet");
}
