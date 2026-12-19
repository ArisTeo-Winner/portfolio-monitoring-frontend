"use client";

/**
 * Accessible primitives for the workspace manager (ADR-0052 §5.1). They live in
 * the feature until the design system adopts them: the shared `Modal` has no
 * dialog semantics or focus management yet.
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ArrowLeft, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

// ── Dialog ───────────────────────────────────────────────────────────────────

const FOCUSABLE = "button:not(:disabled):not([tabindex='-1']), input:not(:disabled), select, textarea, [tabindex='0']";

/** Bottom sheet below sm, centered dialog above. Esc closes (not while busy); focus is trapped and restored. */
export function WorkspaceDialog({
  title,
  onClose,
  onBack,
  busy = false,
  children,
  testId,
}: {
  title: string;
  onClose: () => void;
  onBack?: () => void;
  busy?: boolean;
  children: ReactNode;
  testId?: string;
}) {
  const tc = useTranslations("common");
  const t = useTranslations("portfolioWorkspaces.create");
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = ref.current;
    const first = panel?.querySelector<HTMLElement>("[data-autofocus]") ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => previous?.focus?.();
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && !busy) {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (!items.length) return;
    const [first, last] = [items[0], items[items.length - 1]];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-[#1f2229] bg-[#111317] p-5 text-white shadow-2xl sm:max-w-[480px] sm:rounded-2xl sm:p-6"
        data-testid={testId}
        onKeyDown={onKeyDown}
        ref={ref}
        role="dialog"
      >
        <div className="mb-4 flex items-center gap-2">
          {onBack ? (
            <button aria-label={t("back")} className={iconButton} disabled={busy} onClick={onBack} type="button">
              <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px]" />
            </button>
          ) : null}
          <h2 className="flex-1 text-lg font-semibold" id={titleId}>{title}</h2>
          <button aria-label={tc("close")} className={iconButton} disabled={busy} onClick={onClose} type="button">
            <X aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const iconButton =
  "-m-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[#9aa6b6] transition hover:bg-[#1b2028] hover:text-white disabled:opacity-40";

// ── Menu button (WAI-ARIA menu pattern) ──────────────────────────────────────

/**
 * Focus moves into the menu on open; ↑/↓/Home/End move; Esc returns focus to
 * the trigger; Tab closes. The menu is `position: fixed` so a scrolling list
 * (the sidebar) or a dialog never clips it.
 */
export function MenuButton({
  label,
  trigger,
  triggerClassName,
  children,
  testId,
}: {
  label: string;
  trigger: ReactNode;
  triggerClassName: string;
  children: (close: () => void) => ReactNode;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, right: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemcheckbox]") ?? [])];

  const place = () => {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const estimated = 240;
    const top = rect.bottom + 4 + estimated > window.innerHeight ? Math.max(8, rect.top - 4 - estimated) : rect.bottom + 4;
    setPosition({ top, right: Math.max(8, window.innerWidth - rect.right) });
  };

  useEffect(() => {
    if (open) items()[0]?.focus();
  }, [open]);

  // By id, not by ref: `close` is handed to the render callback below.
  const triggerId = useId();
  const close = useCallback(() => {
    setOpen(false);
    document.getElementById(triggerId)?.focus();
  }, [triggerId]);

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      setOpen(false);
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      const n = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
      list[n]?.focus();
    }
  };

  return (
    <div className="shrink-0" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className={triggerClassName}
        data-testid={testId}
        onClick={() => { place(); setOpen((o) => !o); }}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); place(); setOpen(true); } }}
        id={triggerId}
        ref={button}
        title={label}
        type="button"
      >
        {trigger}
      </button>
      {open ? (
        <div
          aria-label={label}
          className="fixed z-[60] w-64 rounded-xl border border-[#262d3d] bg-[#111317] p-1 shadow-2xl"
          onKeyDown={onMenuKeyDown}
          ref={menu}
          role="menu"
          style={position}
        >
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}

const menuRow = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-1 text-left text-sm outline-none hover:bg-[#1b2028] focus:bg-[#1b2028]";

/** An action. Actions that do not apply are left out of the menu rather than disabled. */
export function MenuItem({
  children,
  onSelect,
  icon,
  danger = false,
}: {
  children: ReactNode;
  onSelect: () => void;
  icon?: ReactNode;
  danger?: boolean;
}) {
  return (
    <button className={cn(menuRow, danger ? "text-[#ff7a7a]" : "text-white")} onClick={onSelect} role="menuitem" tabIndex={-1} type="button">
      {icon}
      <span>{children}</span>
    </button>
  );
}

/**
 * A state of the item, shown as a switch (`menuitemcheckbox`): the switch says
 * whether it is on, so no "already…" text is needed. The menu stays open so the
 * change is visible. `locked` keeps an on switch that cannot be turned off
 * (the default portfolio: there is always exactly one).
 */
export function MenuSwitchItem({
  children,
  checked,
  locked = false,
  onToggle,
  testId,
}: {
  children: ReactNode;
  checked: boolean;
  locked?: boolean;
  onToggle: () => void;
  testId?: string;
}) {
  return (
    <button
      aria-checked={checked}
      aria-disabled={locked || undefined}
      className={cn(menuRow, "justify-between text-white", locked && "cursor-default")}
      data-testid={testId}
      onClick={locked ? undefined : onToggle}
      role="menuitemcheckbox"
      tabIndex={-1}
      type="button"
    >
      <span>{children}</span>
      <span
        aria-hidden="true"
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full border transition",
          checked ? "border-[#17c784] bg-[#17c784]" : "border-[#5b6575] bg-transparent",
          locked && "opacity-60",
        )}
      >
        <span className={cn("absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all", checked ? "left-[18px] bg-[#04140d]" : "left-0.5 bg-[#9aa6b6]")} />
      </span>
    </button>
  );
}

export function MenuSeparator() {
  return <div className="my-1 h-px bg-[#262d3d]" role="separator" />;
}

// ── Radio group keys (WAI-ARIA radio pattern) ────────────────────────────────

/** Put on the `role="radiogroup"` element; options use roving `tabIndex`. Arrows move and select. */
export function radioGroupKeys(e: KeyboardEvent<HTMLElement>) {
  const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
  if (!keys.includes(e.key)) return;
  const options = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
  const i = options.indexOf(document.activeElement as HTMLElement);
  const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
  const n = e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : (i + (forward ? 1 : -1) + options.length) % options.length;
  e.preventDefault();
  options[n]?.focus();
  options[n]?.click();
}

// ── Toasts ───────────────────────────────────────────────────────────────────

export type ToastInput = { text: string; tone?: "ok" | "error"; action?: { label: string; run: () => void | Promise<void> } };
type ToastItem = ToastInput & { id: number };

/**
 * WCAG 2.2.1: 6 s, or 10 s for errors and toasts with an action; paused while
 * hovered or focused; closable. Announced through a polite live region.
 */
export function useToasts() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const show = useCallback((toast: ToastInput) => {
    setItems((list) => [...list, { ...toast, id: Date.now() + Math.random() }]);
  }, []);
  return { items, show, dismiss };
}

export function ToastRegion({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-[70] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2 md:bottom-6"
      data-testid="portfolio-toasts"
    >
      {items.map((toast) => <Toast key={toast.id} onDismiss={onDismiss} toast={toast} />)}
    </div>,
    document.body,
  );
}

function Toast({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  const t = useTranslations("portfolioWorkspaces.toasts");
  const [paused, setPaused] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (paused || running) return;
    const timer = setTimeout(() => onDismiss(toast.id), toast.tone === "error" || toast.action ? 10_000 : 6_000);
    return () => clearTimeout(timer);
  }, [paused, running, toast, onDismiss]);

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-xl py-1 pl-4 pr-1 text-sm font-medium shadow-2xl",
        toast.tone === "error" ? "bg-[#ff7a7a] text-[#04140d]" : "bg-[#eef2f6] text-[#0f1419]",
      )}
      onBlur={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <span className="flex-1 py-2">{toast.text}</span>
      {toast.action ? (
        <button
          className="h-11 shrink-0 rounded-lg px-3 font-semibold underline underline-offset-2 hover:bg-black/10 disabled:opacity-60"
          disabled={running}
          onClick={async () => {
            setRunning(true);
            try {
              await toast.action?.run();
            } finally {
              onDismiss(toast.id);
            }
          }}
          type="button"
        >
          {toast.action.label}
        </button>
      ) : null}
      <button aria-label={t("close")} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-black/10" onClick={() => onDismiss(toast.id)} type="button">
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
