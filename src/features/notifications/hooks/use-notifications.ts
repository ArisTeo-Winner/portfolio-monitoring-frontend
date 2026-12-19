"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/notifications/api/get-notifications";
import type { MockLocale } from "@/features/notifications/api/notifications.mock";
import type { Notification } from "@/features/notifications/types/notification.types";

const PAGE_SIZE = 20;
const UNREAD_CAP = 99;

// ── Shared unread-count store ───────────────────────────────────────────────
// One poll loop feeds every bell (desktop header + mobile header), so we never
// run two loops. Contract: poll ~60s only while the tab is visible, and refresh
// on focus; there is no SSE. The loop runs only while something is subscribed.

const POLL_MS = 60_000;

let unread = 0;
let loaded = false;
const subscribers = new Set<() => void>();

let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  subscribers.forEach((fn) => fn());
}

async function pollUnread() {
  // Skip the network round-trip while the tab is hidden; resume on focus.
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  try {
    const { unread: next } = await getUnreadCount();
    unread = Math.min(next, UNREAD_CAP);
    loaded = true;
    emit();
  } catch {
    // Swallow: the bell must never break the shell. Keep the last known count.
  }
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    await pollUnread();
    if (started) schedule();
  }, POLL_MS);
}

function start() {
  if (started) return;
  started = true;
  void pollUnread();
  schedule();
}

function stop() {
  started = false;
  if (timer) clearTimeout(timer);
  timer = null;
}

/** Nudge the shared count without waiting for the next poll (after mark-read). */
export function refreshUnreadCount() {
  void pollUnread();
}

/** Optimistically set the shared count (e.g. to 0 right after mark-all-read). */
export function setUnreadCount(next: number) {
  unread = Math.min(Math.max(next, 0), UNREAD_CAP);
  loaded = true;
  emit();
}

export function useUnreadCount(): { unread: number; loaded: boolean } {
  const [, force] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    subscribers.add(force);
    start();

    const onVisible = () => {
      if (document.visibilityState === "visible") void pollUnread();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      subscribers.delete(force);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      if (subscribers.size === 0) stop();
    };
  }, []);

  return { unread, loaded };
}

/** Test-only: reset the shared unread store between cases. */
export function __resetUnreadStore() {
  stop();
  unread = 0;
  loaded = false;
  subscribers.clear();
}

// ── Per-consumer notification list ──────────────────────────────────────────
// The panel owns its own list state (cursor pagination, mark actions). It fetches
// the first page lazily — pass `enabled` true when the panel opens so a closed
// panel costs nothing.

export type NotificationListState = {
  items: Notification[];
  status: "idle" | "loading" | "loadingMore" | "ready" | "error";
  hasMore: boolean;
  markAllRead: () => Promise<void>;
  markOneRead: (id: string) => Promise<void>;
  loadMore: () => Promise<void>;
  reload: () => Promise<void>;
};

export function useNotificationList(locale: MockLocale, enabled: boolean): NotificationListState {
  const [items, setItems] = useState<Notification[]>([]);
  const [status, setStatus] = useState<NotificationListState["status"]>("idle");
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  // serverTime from the first painted page — passed verbatim to read-all so we
  // never mark notifications that arrived after this page (contract review #1).
  const serverTimeRef = useRef<string | undefined>(undefined);
  const didInitialLoad = useRef(false);

  const loadFirst = useCallback(async () => {
    setStatus("loading");
    try {
      const page = await listNotifications({ limit: PAGE_SIZE }, locale);
      setItems(page.items);
      setCursor(page.nextCursor);
      setHasMore(page.nextCursor !== null);
      serverTimeRef.current = page.serverTime;
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [locale]);

  // Fetch the first page the first time the panel opens, and refetch on locale
  // change (title/body are localized at the source).
  useEffect(() => {
    if (!enabled) return;
    if (didInitialLoad.current) return;
    didInitialLoad.current = true;
    void loadFirst();
  }, [enabled, loadFirst]);

  useEffect(() => {
    if (didInitialLoad.current) void loadFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const loadMore = useCallback(async () => {
    if (!cursor || status === "loadingMore") return;
    setStatus("loadingMore");
    try {
      const page = await listNotifications({ cursor, limit: PAGE_SIZE }, locale);
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
      setHasMore(page.nextCursor !== null);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [cursor, locale, status]);

  const markOneRead = useCallback(async (id: string) => {
    setItems((prev) =>
      prev.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)),
    );
    try {
      await markNotificationRead(id);
    } finally {
      refreshUnreadCount();
    }
  }, []);

  const markAllRead = useCallback(async () => {
    const stamp = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: stamp })));
    setUnreadCount(0);
    try {
      await markAllNotificationsRead(serverTimeRef.current);
    } finally {
      refreshUnreadCount();
    }
  }, []);

  return { items, status, hasMore, markAllRead, markOneRead, loadMore, reload: loadFirst };
}
