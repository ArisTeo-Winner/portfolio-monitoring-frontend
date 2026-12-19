// Contract: docs/contracts/notifications.v1.openapi.yaml (backend "Notification
// Service", v1). These types mirror the frozen v1 shapes so the mock layer and
// the eventual live API client are interchangeable. See
// src/features/notifications/api/notifications.mock.ts for the in-memory source.

export type NotificationCategory = "PORTFOLIO_EVENT" | "MARKET_ALERT" | "FILING";

// Known templates we render richly. Unknown templates must still render from
// title/body alone (contract: "Tolerar category/template desconocidos").
export type NotificationTemplate = "SPLIT_ADJUSTED" | (string & {});

export type SplitKind = "SPLIT" | "REVERSE_SPLIT";

// params for template SPLIT_ADJUSTED. ratioFrom old shares → ratioTo new shares
// (split 4×1 = 1→4; agrupamiento 1 por 100 = 100→1). quantityBefore/After land
// in v2 and are always null today.
export type SplitAdjustedParams = {
  symbol: string;
  exchangeMic: string;
  ratioFrom: number;
  ratioTo: number;
  kind: SplitKind;
  effectiveDate: string; // date (YYYY-MM-DD)
  corporateActionId: string; // uuid
  quantityBefore: string | null;
  quantityAfter: string | null;
};

export type Notification = {
  id: string; // uuid
  category: NotificationCategory;
  template: NotificationTemplate;
  // title/body arrive already localized in the user's language — render as-is.
  title: string;
  body: string;
  params: Record<string, unknown>;
  createdAt: string; // date-time
  readAt: string | null;
};

// GET /api/v1/me/notifications
export type NotificationPage = {
  items: Notification[];
  nextCursor: string | null;
  // Added in review: server instant to pass verbatim as `upTo` in read-all so we
  // never mark notifications that arrived after the list was painted.
  serverTime: string; // date-time
};

export type NotificationListQuery = {
  cursor?: string | null;
  limit?: number; // 1–50, default 20
  unreadOnly?: boolean;
  category?: NotificationCategory;
};

// GET /api/v1/me/notifications/unread-count — capped at 99 by the backend.
export type UnreadCount = {
  unread: number;
};

// Narrowing helper for the rich SPLIT_ADJUSTED renderer.
export function asSplitAdjustedParams(
  notification: Notification,
): SplitAdjustedParams | null {
  if (notification.template !== "SPLIT_ADJUSTED") return null;
  const p = notification.params as Partial<SplitAdjustedParams>;
  if (typeof p.symbol !== "string" || typeof p.ratioFrom !== "number" || typeof p.ratioTo !== "number") {
    return null;
  }
  return p as SplitAdjustedParams;
}
