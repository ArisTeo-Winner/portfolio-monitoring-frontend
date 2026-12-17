// In-memory mock of the Notification Service v1 contract
// (docs/contracts/notifications.v1.openapi.yaml). This stands in for the backend
// until it ships: the UI wires against get-notifications.ts, which delegates here
// today and will swap to apiRequest once the endpoints are live. The mock keeps
// the same shapes, cursor semantics and 99-cap so nothing in the UI changes then.

import type {
  Notification,
  NotificationListQuery,
  NotificationPage,
  UnreadCount,
} from "@/features/notifications/types/notification.types";

export type MockLocale = "es" | "en";

const UNREAD_CAP = 99;
const DEFAULT_LIMIT = 20;
const LATENCY_MS = 220;

// Fixtures keyed by locale: the backend localizes title/body server-side, so the
// mock mirrors that by picking the active locale's copy at read time. createdAt is
// relative to module load so the "time ago" labels stay fresh across a session.
const NOW = Date.now();
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

type Localized = { es: string; en: string };

type MockSeed = {
  id: string;
  category: Notification["category"];
  template: Notification["template"];
  title: Localized;
  body: Localized;
  params: Record<string, unknown>;
  createdAt: string;
  read: boolean;
};

// Ordered newest → oldest, matching the contract's createdAt desc (+id desc).
const SEED: MockSeed[] = [
  {
    id: "7b1d4e62-0a11-4c2e-9e3a-1f0c2d3b4a01",
    category: "PORTFOLIO_EVENT",
    template: "SPLIT_ADJUSTED",
    title: { es: "AAPL: agrupamiento 1 por 100", en: "AAPL: 1-for-100 reverse split" },
    body: {
      es: "Efectivo el 16 dic 2026. Tu posición ya refleja el ajuste.",
      en: "Effective Dec 16, 2026. Your position already reflects the adjustment.",
    },
    params: {
      symbol: "AAPL",
      exchangeMic: "XNAS",
      ratioFrom: 100,
      ratioTo: 1,
      kind: "REVERSE_SPLIT",
      effectiveDate: "2026-12-16",
      corporateActionId: "c0a80101-0000-4000-8000-000000000001",
      quantityBefore: null,
      quantityAfter: null,
    },
    createdAt: minutesAgo(4),
    read: false,
  },
  {
    id: "7b1d4e62-0a11-4c2e-9e3a-1f0c2d3b4a02",
    category: "PORTFOLIO_EVENT",
    template: "SPLIT_ADJUSTED",
    title: { es: "NVDA: split 4 por 1", en: "NVDA: 4-for-1 split" },
    body: {
      es: "Efectivo el 10 dic 2026. Tu posición ya refleja el ajuste.",
      en: "Effective Dec 10, 2026. Your position already reflects the adjustment.",
    },
    params: {
      symbol: "NVDA",
      exchangeMic: "XNAS",
      ratioFrom: 1,
      ratioTo: 4,
      kind: "SPLIT",
      effectiveDate: "2026-12-10",
      corporateActionId: "c0a80101-0000-4000-8000-000000000002",
      quantityBefore: null,
      quantityAfter: null,
    },
    createdAt: hoursAgo(20),
    read: false,
  },
  {
    id: "7b1d4e62-0a11-4c2e-9e3a-1f0c2d3b4a03",
    category: "MARKET_ALERT",
    template: "PRICE_ALERT",
    title: { es: "BTC superó los $100,000", en: "BTC crossed $100,000" },
    body: {
      es: "Bitcoin alcanzó tu umbral de alerta.",
      en: "Bitcoin reached your alert threshold.",
    },
    params: { symbol: "BTC" },
    createdAt: daysAgo(2),
    read: false,
  },
  {
    id: "7b1d4e62-0a11-4c2e-9e3a-1f0c2d3b4a04",
    category: "FILING",
    template: "FILING_PUBLISHED",
    title: { es: "GOOGL publicó un 10-K", en: "GOOGL filed a 10-K" },
    body: {
      es: "Alphabet Inc. presentó su reporte anual ante la SEC.",
      en: "Alphabet Inc. submitted its annual report to the SEC.",
    },
    params: { symbol: "GOOGL" },
    createdAt: daysAgo(5),
    read: true,
  },
  {
    id: "7b1d4e62-0a11-4c2e-9e3a-1f0c2d3b4a05",
    category: "PORTFOLIO_EVENT",
    template: "DIVIDEND_PAID",
    title: { es: "Dividendo recibido: GOOGL", en: "Dividend received: GOOGL" },
    body: {
      es: "Se registró un dividendo en tu posición de Alphabet.",
      en: "A dividend was recorded on your Alphabet position.",
    },
    params: { symbol: "GOOGL" },
    createdAt: daysAgo(9),
    read: true,
  },
];

// Mutable session state so markRead / markAllRead are observable across calls.
const readState = new Map<string, boolean>(SEED.map((s) => [s.id, s.read]));

function toNotification(seed: MockSeed, locale: MockLocale): Notification {
  return {
    id: seed.id,
    category: seed.category,
    template: seed.template,
    title: seed.title[locale],
    body: seed.body[locale],
    params: seed.params,
    createdAt: seed.createdAt,
    readAt: readState.get(seed.id) ? seed.createdAt : null,
  };
}

const delay = (ms = LATENCY_MS) => new Promise((r) => setTimeout(r, ms));

// Cursor is "last createdAt+id seen" (keyset), base64-encoded, matching the
// contract's stable keyset pagination (no offset; new items appear on reload of
// the first page without duplicating or shifting the current page).
function encodeCursor(seed: MockSeed): string {
  return btoa(`${seed.createdAt}|${seed.id}`);
}
function decodeCursor(cursor: string): { createdAt: string; id: string } | null {
  try {
    const [createdAt, id] = atob(cursor).split("|");
    if (!createdAt || !id) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}

export async function mockListNotifications(
  query: NotificationListQuery,
  locale: MockLocale,
): Promise<NotificationPage> {
  await delay();
  const limit = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), 50);

  let rows = SEED.filter((s) => {
    if (query.unreadOnly && readState.get(s.id)) return false;
    if (query.category && s.category !== query.category) return false;
    return true;
  });

  if (query.cursor) {
    const after = decodeCursor(query.cursor);
    if (after) {
      const idx = rows.findIndex((s) => s.id === after.id);
      rows = idx >= 0 ? rows.slice(idx + 1) : rows;
    }
  }

  const slice = rows.slice(0, limit);
  const last = slice[slice.length - 1];
  const hasMore = last ? rows.indexOf(last) < rows.length - 1 : false;

  return {
    items: slice.map((s) => toNotification(s, locale)),
    nextCursor: hasMore && last ? encodeCursor(last) : null,
    serverTime: new Date().toISOString(),
  };
}

export async function mockUnreadCount(): Promise<UnreadCount> {
  await delay(120);
  const unread = SEED.reduce((n, s) => (readState.get(s.id) ? n : n + 1), 0);
  return { unread: Math.min(unread, UNREAD_CAP) };
}

// POST /{id}/read — 204 idempotent.
export async function mockMarkRead(id: string): Promise<void> {
  await delay(120);
  if (readState.has(id)) readState.set(id, true);
}

// POST /read-all { upTo? } — marks everything created at or before `upTo` (the
// serverTime from the painted page) so newer arrivals stay unread.
export async function mockMarkAllRead(upTo?: string): Promise<void> {
  await delay(140);
  const cutoff = upTo ? Date.parse(upTo) : Number.POSITIVE_INFINITY;
  SEED.forEach((s) => {
    if (Date.parse(s.createdAt) <= cutoff) readState.set(s.id, true);
  });
}

/** Test-only: restore the fixture read-state between cases. */
export function __resetNotificationsMock() {
  SEED.forEach((s) => readState.set(s.id, s.read));
}
