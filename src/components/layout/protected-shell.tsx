"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Messages } from "next-intl";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import {
  ArrowUpRight,
  ArrowLeftRight,
  Bell,
  Briefcase,
  ChevronDown,
  Coins,
  FileText,
  Globe,
  Home,
  Key,
  Languages,
  LineChart,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AddTransactionModal } from "@/components/transactions/add-transaction-modal";
import { MarketStatusChip } from "@/features/market/components/MarketStatusChip";
import { AddTransactionModalProvider, type OpenAddTransactionModalOptions } from "@/components/layout/add-transaction-modal-context";
import { logout } from "@/features/auth/api/logout";
import { clearSession, persistSession, readSession } from "@/features/auth/lib/session";
import { endpoints } from "@/lib/api/endpoints";
import { getPortfolio, invalidatePortfolioCache } from "@/features/portfolio/api/get-portfolio";
import { getPortfolioSummary } from "@/features/portfolio/api/get-portfolio-summary";
import { updateAccountSettings } from "@/features/settings/api/settings";
import { getUsdMxnRateCached } from "@/features/marketdata/api/get-usd-mxn-rate";
import { getMe } from "@/features/users/api/get-me";
import type { UserResponse } from "@/features/users/types/user.types";
import { isMercadosNavEnabled } from "@/lib/navigation/nav-features";
import { getPortfolioNavBadge } from "@/lib/navigation/release-badges";
import { computePortfolioTotals, formatDisplayMoney, formatSignedDisplayMoney, normalizeBaseCurrency, resolveDisplayCurrency, type BaseCurrency } from "@/lib/utils/currency";

type NavMessageKey = keyof Messages["nav"];

type NavItem = {
  href: string;
  // i18n keys into the "nav" namespace (ADR-0048), resolved with `tNav` at render.
  labelKey: NavMessageKey;
  mobileLabelKey: NavMessageKey;
  icon: LucideIcon;
  badge?: string;
  comingSoon?: boolean;
};

type ActiveDropdown =
  | "language"
  | "currency"
  | "notifications"
  | "settings"
  | "profile"
  | "search-mobile"
  | null;

type AppLocale = (typeof routing.locales)[number];

// Labels live in `preferencesMenu.currency.<code>` (ADR-0048).
const BASE_CURRENCY_OPTIONS: { code: BaseCurrency; available: boolean }[] = [
  { code: "USD", available: true },
  // EUR is not supported by the presentation-currency layer yet (no USD/EUR FX
  // pair in v1), mirroring the disabled option in account settings.
  { code: "EUR", available: false },
  { code: "MXN", available: true },
];

export function ProtectedShell({ children }: { children: ReactNode }) {
  // ADR-0048: locale-aware navigation primitives from @/i18n/navigation strip
  // the /[locale] prefix in `pathname` and preserve the active locale on push/replace.
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const tNav = useTranslations("nav");
  const tLang = useTranslations("languageSwitcher");
  const tPrefs = useTranslations("preferencesMenu");
  const t = useTranslations("shell");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const navRef = useRef<HTMLElement | null>(null);
  const marketsEnabled = isMercadosNavEnabled();

  const [loggingOut, setLoggingOut] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [activeDropdown, setActiveDropdown] = useState<ActiveDropdown>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalConfig, setAddModalConfig] = useState<OpenAddTransactionModalOptions>({});
  const openAddTransactionModal = useCallback((options?: OpenAddTransactionModalOptions) => {
    setAddModalConfig(options ?? {});
    setAddModalOpen(true);
  }, [setAddModalConfig, setAddModalOpen]);
  const [user, setUser] = useState<UserResponse | null>(null);
  const [savingCurrency, setSavingCurrency] = useState<BaseCurrency | null>(null);
  const [currencyError, setCurrencyError] = useState<string | null>(null);
  const [portfolioSummary, setPortfolioSummary] = useState<{
    total: string;
    changeValue: string;
    changePercent: string;
    positive: boolean;
  } | null>(null);
  // Onboarding: while the portfolio is empty, the dashboard/portfolio pages show
  // a single prominent "add / import" call to action, so the header's duplicate
  // add buttons are hidden until the user has at least one asset. `null` = not
  // loaded yet (button stays visible to avoid hiding it for existing users).
  const [hasAssets, setHasAssets] = useState<boolean | null>(null);
  const showHeaderAddButton = hasAssets !== false;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target;
      if (navRef.current && target instanceof Node && !navRef.current.contains(target)) {
        setActiveDropdown(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const session = readSession();

      if (session?.accessToken) {
        // Access token already in memory — session is live.
        if (!cancelled) {
          setSessionReady(true);
          getMe().then(setUser).catch(() => {});
        }
        return;
      }

      // No token in memory (e.g. after a page reload).
      // Attempt silent session recovery via the HttpOnly refresh-token cookie.
      try {
        const response = await fetch(endpoints.bff.refresh, {
          method: "POST",
          cache: "no-store",
          // Same-origin BFF call: sends the HttpOnly `cpm.rt` cookie for silent
          // session recovery; the BFF replays it to the backend.
          credentials: "same-origin",
          // Bound the wait so a cold-starting/slow backend can't strand the
          // user on the loading skeleton — fall through to the login redirect.
          signal: AbortSignal.timeout(8_000),
        });

        if (response.ok) {
          const body = (await response.json()) as Record<string, unknown>;
          if (typeof body?.accessToken === "string") {
            persistSession(body.accessToken);
            if (!cancelled) {
              setSessionReady(true);
              getMe().then(setUser).catch(() => {});
            }
            return;
          }
        }
      } catch {
        // Network error — fall through to redirect.
      }

      // Refresh failed (no valid cookie or server error) → send to login.
      if (!cancelled) {
        router.replace("/login");
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setActiveDropdown(null);
  }, [pathname]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMobileMenuOpen]);

  // ADR-0010: active base/display currency (source of truth = users.preferred_currency).
  // Declared before refreshPortfolioTotal so it can be the display-currency fallback
  // for an empty portfolio (no presentation envelope), keeping the nav balance in the
  // selected currency instead of defaulting to USD.
  const baseCurrency = normalizeBaseCurrency(user?.preferredCurrency);

  const refreshPortfolioTotal = useCallback(async (force = false) => {
    try {
      const [entries, usdMxnRate, summary] = await Promise.all([
        getPortfolio({ force }),
        getUsdMxnRateCached()
          .then((fx) => fx.rate)
          .catch(() => null),
        getPortfolioSummary().catch(() => null),
      ]);
      const totals = computePortfolioTotals(entries, usdMxnRate);
      // With holdings the backend envelope carries the display currency; when the
      // portfolio is empty there is no envelope, so fall back to the active base
      // currency instead of resolveDisplayCurrency's hardcoded USD default.
      const displayCurrency = entries[0]?.presentation ? resolveDisplayCurrency(entries[0].presentation) : baseCurrency;
      const invested = entries.reduce((acc, entry) => acc + Number(entry.totalInvested), 0);
      const unrealized = entries.reduce((acc, entry) => acc + Number(entry.totalProfitLoss), 0);
      // ADR-0014: the nav delta shows the complete Rendimiento total (realized +
      // unrealized + dividends) to match the portfolio/dashboard headline; falls
      // back to the entries' unrealized P&L when the summary is unavailable.
      const change = summary?.totalReturn ?? unrealized;
      const percent = summary?.totalReturnPercent ?? (invested > 0 ? (unrealized / invested) * 100 : 0);

      setHasAssets(entries.length > 0);
      setPortfolioSummary({
        total: formatDisplayMoney(totals.totalUsd, displayCurrency),
        changeValue: formatSignedDisplayMoney(change, displayCurrency),
        changePercent: `${percent >= 0 ? "+" : ""}${percent.toFixed(2)}%`,
        positive: change >= 0,
      });
    } catch {
      setPortfolioSummary(null);
    }
  }, [baseCurrency]);

  useEffect(() => {
    if (!sessionReady) return;
    void refreshPortfolioTotal();
  }, [pathname, refreshPortfolioTotal, sessionReady]);

  useEffect(() => {
    if (!sessionReady) return;

    const handleRefresh = () => {
      void refreshPortfolioTotal(true);
    };

    const handleFocus = () => {
      void refreshPortfolioTotal();
    };

    window.addEventListener("portfolio:refresh", handleRefresh);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("portfolio:refresh", handleRefresh);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshPortfolioTotal, sessionReady]);

  const toggleDropdown = (name: Exclude<ActiveDropdown, null>) => {
    setActiveDropdown((current) => (current === name ? null : name));
  };

  // The base currency can also be changed in Settings > Cuenta, so re-read the
  // profile whenever the currency selector opens to mark the currently saved option.
  useEffect(() => {
    if (activeDropdown !== "currency") return;
    setCurrencyError(null);
    getMe().then(setUser).catch(() => {});
  }, [activeDropdown]);

  // Source of truth is users.preferred_currency (ADR-0010): persist it with the
  // same full-profile PUT the account form sends, then refetch valuations so the
  // backend's presentation envelope comes back in the new currency.
  async function handleBaseCurrencyChange(currency: BaseCurrency) {
    if (!user || savingCurrency || currency === baseCurrency) return;

    setSavingCurrency(currency);
    setCurrencyError(null);

    try {
      const updated = await updateAccountSettings({
        firstName: user.firstName ?? "",
        lastName: user.lastName ?? "",
        phoneNumber: user.phoneNumber ?? "",
        address: user.address ?? "",
        city: user.city ?? "",
        state: user.state ?? "",
        postalCode: user.postalCode ?? "",
        country: user.country ?? "",
        dateOfBirth: user.dateOfBirth ? user.dateOfBirth.slice(0, 10) : null,
        preferredCurrency: currency,
        timezone: user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
      setUser({ ...user, preferredCurrency: normalizeBaseCurrency(updated?.preferredCurrency ?? currency) });
      invalidatePortfolioCache();
      // ADR-0044 F2: the history series and summary are now denominated in the base
      // currency (value, cost and TWR/MWR all differ between USD and MXN), so drop
      // their caches on a currency switch instead of letting the previous currency's
      // figures linger for up to `staleTime`. Prefix match covers the currency suffix.
      await queryClient.invalidateQueries({ queryKey: ["portfolio-history"] });
      await queryClient.invalidateQueries({ queryKey: ["portfolio-summary"] });
      window.dispatchEvent(new Event("portfolio:refresh"));
      router.refresh();
      setActiveDropdown(null);
    } catch {
      setCurrencyError(tPrefs("currencyError"));
    } finally {
      setSavingCurrency(null);
    }
  }

  // ADR-0048: same page, only the locale segment changes (desktop popover + mobile menu).
  const handleLocaleChange = useCallback(
    (next: AppLocale) => {
      setActiveDropdown(null);
      setIsMobileMenuOpen(false);
      if (next !== locale) {
        router.replace(pathname, { locale: next });
      }
    },
    [locale, pathname, router],
  );

  const handleMobileNavigation = useCallback(
    (href: string) => {
      setActiveDropdown(null);
      setIsMobileMenuOpen(false);

      if (pathname !== href) {
        router.push(href);
      }

      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          window.scrollTo(0, 0);
        });
      }
    },
    [pathname, router],
  );

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await logout();
    } catch {
      // Clear local session even if remote logout fails.
    } finally {
      clearSession();
      router.replace("/login");
      router.refresh();
      setLoggingOut(false);
    }
  }

  const displayInitial =
    user?.firstName?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase() || "U";
  const displayName = user?.firstName
    ? `${user.firstName} ${user.lastName || ""}`.trim()
    : user?.username || t("defaultUserName");
  const displayUsername = user?.username || user?.email?.split("@")[0] || "";
  const displayEmail = user?.email || "";
  const navItems = buildPrimaryNav(marketsEnabled);
  const mobileBottomNav = buildMobileBottomNav(marketsEnabled);
  if (!sessionReady) {
    return (
      <div className="min-h-dvh bg-[#08090d] text-zinc-50">
        <div className="mx-auto max-w-[1440px] px-4 py-4 md:px-6 md:py-6 lg:px-8">
          <div className="h-20 animate-pulse rounded-2xl bg-[#101216]" />
        </div>
      </div>
    );
  }

  return (
    <AddTransactionModalProvider value={{ openAddTransactionModal }}>
    <div className="relative min-h-dvh overflow-x-hidden bg-[#0F1116] font-sans text-zinc-50 selection:bg-emerald-500/30 md:bg-[#09090b]">
      <header
        ref={navRef}
        className="sticky top-0 z-50 border-b border-[#262D3D] bg-[#0F1116]/95 backdrop-blur-md md:border-zinc-800/60 md:bg-[#09090b]/90"
      >
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-3 py-2 md:h-16 md:px-6 md:py-0 lg:px-8">
          <Link className="flex shrink-0 items-center gap-2" href="/dashboard">
            <div className="rounded-full bg-zinc-50 p-1.5 shadow-[0_0_10px_rgba(255,255,255,0.2)]">
              <svg
                fill="none"
                height="14"
                viewBox="0 0 24 24"
                width="14"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M12 2L2 22H22L12 2Z" fill="#09090b" />
              </svg>
            </div>
            <span className="text-[1rem] font-bold tracking-tight text-zinc-50 md:text-lg">{tCommon("appName")}</span>
          </Link>

          {/* min-w-0 + hide-scrollbar let the row scroll in the tight lg→xl band
              instead of letting items shrink until their whitespace-nowrap labels
              overflow and overlap each other (and the balance cluster). */}
          <nav className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto hide-scrollbar lg:flex xl:gap-2">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

              if (item.comingSoon) {
                return (
                  <span
                    className="inline-flex shrink-0 cursor-default items-center gap-2 rounded-full px-2.5 py-2 text-sm font-medium opacity-45 xl:px-3"
                    key={item.href}
                    title={tNav("soon")}
                  >
                    <span className="whitespace-nowrap text-zinc-400">{tNav(item.labelKey)}</span>
                    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#7f8aa3]">
                      {tNav("soon")}
                    </span>
                  </span>
                );
              }

              return (
                <Link
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-2.5 py-2 text-sm transition xl:px-3 ${
                    active
                      ? "bg-[#11161a] font-semibold text-white"
                      : "font-medium text-zinc-400 hover:bg-[#111317] hover:text-white"
                  }`}
                  href={item.href}
                  key={item.href}
                >
                  <span className="whitespace-nowrap">{tNav(item.labelKey)}</span>
                  {item.badge ? <NavBadge>{tNav("newBadge")}</NavBadge> : null}
                </Link>
              );
            })}
          </nav>

          <div className="hidden shrink-0 items-center gap-1.5 lg:flex xl:gap-2">
            <DesktopBalanceSummary
              onAddAsset={() => openAddTransactionModal()}
              showAddButton={showHeaderAddButton}
              showBalance={pathname !== "/dashboard" && !pathname.startsWith("/portfolio")}
              summary={portfolioSummary}
            />

            {/* ADR-0012: the global market indicator replaces the desktop search box,
                between "+ Activo" and the Globe icon. Mobile keeps its own search. */}
            <MarketStatusChip className="hidden xl:flex" />

            {/* Language selector (ADR-0048): the globe signals language only.
                Currency moved to its own control to the right. */}
            <div className="relative">
              <button
                aria-expanded={activeDropdown === "language"}
                aria-haspopup="menu"
                aria-label={tLang("label")}
                className={`relative inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[0.8125rem] font-semibold transition ${
                  activeDropdown === "language"
                    ? "bg-zinc-800 text-zinc-50"
                    : "text-zinc-300 hover:bg-zinc-900/80 hover:text-zinc-50"
                }`}
                onClick={() => toggleDropdown("language")}
                type="button"
              >
                <Globe className="h-[18px] w-[18px] text-zinc-400" />
                <span className="uppercase">{locale}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${
                    activeDropdown === "language" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {activeDropdown === "language" ? (
                <DesktopPopover align="right">
                  <PopoverSectionTitle>{tLang("label")}</PopoverSectionTitle>
                  {routing.locales.map((code) => (
                    <PopoverAction
                      active={locale === code}
                      key={code}
                      onClick={() => handleLocaleChange(code)}
                      testId={`locale-option-${code}`}
                    >
                      {/* Language names are endonyms (same in every locale). */}
                      {code.toUpperCase()} {tLang(code)}
                    </PopoverAction>
                  ))}
                </DesktopPopover>
              ) : null}
            </div>

            {/* Currency selector: the coins icon signals the display/base currency,
                distinct from the language globe. The active code is always visible. */}
            <div className="relative">
              <button
                aria-expanded={activeDropdown === "currency"}
                aria-haspopup="menu"
                aria-label={tPrefs("trigger")}
                className={`relative inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[0.8125rem] font-semibold transition ${
                  activeDropdown === "currency"
                    ? "bg-zinc-800 text-zinc-50"
                    : "text-zinc-300 hover:bg-zinc-900/80 hover:text-zinc-50"
                }`}
                onClick={() => toggleDropdown("currency")}
                type="button"
              >
                <Coins className="h-[18px] w-[18px] text-zinc-400" />
                <span className="tabular-nums">{baseCurrency}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${
                    activeDropdown === "currency" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {activeDropdown === "currency" ? (
                <DesktopPopover align="right">
                  <PopoverSectionTitle>{tPrefs("baseCurrency")}</PopoverSectionTitle>
                  {BASE_CURRENCY_OPTIONS.map((option) => (
                    <PopoverAction
                      active={option.code === baseCurrency}
                      disabled={!option.available || !user || savingCurrency !== null}
                      hint={!option.available ? tPrefs("unavailable") : savingCurrency === option.code ? tPrefs("saving") : undefined}
                      key={option.code}
                      onClick={() => void handleBaseCurrencyChange(option.code)}
                      testId={`base-currency-${option.code.toLowerCase()}`}
                    >
                      {tPrefs(`currency.${option.code}`)}
                    </PopoverAction>
                  ))}
                  {currencyError ? (
                    <p className="px-4 pt-2 text-xs text-rose-400" role="alert">{currencyError}</p>
                  ) : null}
                </DesktopPopover>
              ) : null}
            </div>

            <div className="relative">
              <DesktopIconButton
                active={activeDropdown === "notifications"}
                ariaLabel={t("notifications")}
                onClick={() => toggleDropdown("notifications")}
              >
                <Bell className="h-5 w-5" />
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full border border-[#09090b] bg-emerald-500" />
              </DesktopIconButton>
              {activeDropdown === "notifications" ? (
                <DesktopPopover align="right" wide>
                  <div className="flex items-center justify-between border-b border-zinc-800/60 px-4 py-3">
                    <h4 className="text-sm font-bold text-zinc-50">{t("notifications")}</h4>
                    <button className="text-xs font-medium text-emerald-500 hover:text-emerald-400" type="button">
                      {t("markRead")}
                    </button>
                  </div>
                  <div className="px-4 py-3">
                    <NotificationItem />
                  </div>
                  <div className="border-t border-zinc-800/60 px-4 py-2 text-center">
                    <button className="text-xs font-medium text-zinc-400 hover:text-zinc-50" type="button">
                      {t("viewAllNotifications")}
                    </button>
                  </div>
                </DesktopPopover>
              ) : null}
            </div>

            <div className="relative">
              <DesktopIconButton
                active={activeDropdown === "settings"}
                ariaLabel={t("settings")}
                onClick={() => toggleDropdown("settings")}
              >
                <Settings className="h-5 w-5" />
              </DesktopIconButton>
              {activeDropdown === "settings" ? (
                <DesktopPopover align="right">
                  <PopoverSectionTitle>{t("preferences")}</PopoverSectionTitle>
                  <div className="flex items-center justify-between px-4 py-2">
                    <span className="text-sm text-zinc-300">{t("visualTheme")}</span>
                    <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
                      <button className="rounded-md p-1 text-zinc-500 hover:text-zinc-300" type="button">
                        <Sun className="h-3.5 w-3.5" />
                      </button>
                      <button className="rounded-md bg-zinc-800 p-1 text-zinc-50" type="button">
                        <Moon className="h-3.5 w-3.5" />
                      </button>
                      <button className="rounded-md p-1 text-zinc-500 hover:text-zinc-300" type="button">
                        <Monitor className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="my-2 border-t border-zinc-800/60" />
                  <PopoverSectionTitle>{t("management")}</PopoverSectionTitle>
                  <PopoverLink href="/settings/preferences">
                    <Monitor className="h-4 w-4 text-zinc-400" />
                    {t("preferences")}
                  </PopoverLink>
                  <PopoverLink href="/settings/security">
                    <ShieldCheck className="h-4 w-4 text-zinc-400" />
                    {t("securityTokens")}
                  </PopoverLink>
                </DesktopPopover>
              ) : null}
            </div>

            <div className="relative ml-1">
              <button
                className={`inline-flex items-center gap-2 rounded-full border px-2 py-1 transition ${
                  activeDropdown === "profile"
                    ? "border-zinc-700 bg-zinc-800"
                    : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-800"
                }`}
                onClick={() => toggleDropdown("profile")}
                type="button"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/20 text-xs font-bold text-emerald-500">
                  {displayInitial}
                </div>
                <div className="hidden min-w-0 text-left 2xl:block">
                  <p className="truncate text-xs font-semibold text-zinc-100">{displayName}</p>
                  <p className="truncate text-[11px] text-zinc-500">{displayUsername}</p>
                </div>
              </button>
              {activeDropdown === "profile" ? (
                <DesktopPopover align="right">
                  <div className="mb-2 flex items-center gap-3 border-b border-zinc-800/60 px-4 py-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/20 text-base font-bold text-emerald-500">
                      {displayInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-zinc-50">{displayName}</p>
                      <p className="truncate text-xs text-zinc-500">{displayEmail}</p>
                    </div>
                  </div>
                  <PopoverLink href="/settings/account">
                    <User className="h-4 w-4 text-zinc-400" />
                    {t("accountSummary")}
                  </PopoverLink>
                  <PopoverLink href="#">
                    <Wallet className="h-4 w-4 text-zinc-400" />
                    {t("myPortfolios")}
                  </PopoverLink>
                  <PopoverLink href="#">
                    <FileText className="h-4 w-4 text-zinc-400" />
                    {t("importCsv")}
                  </PopoverLink>
                  <PopoverLink href="/settings/preferences">
                    <Key className="h-4 w-4 text-zinc-400" />
                    {t("preferences")}
                  </PopoverLink>
                  <div className="my-2 border-t border-zinc-800/60" />
                  <button
                    className="flex w-full items-center gap-3 px-4 py-2 text-sm font-medium text-rose-500 transition hover:bg-rose-500/10"
                    disabled={loggingOut}
                    onClick={() => {
                      setActiveDropdown(null);
                      void handleLogout();
                    }}
                    type="button"
                  >
                    <LogOut className="h-4 w-4" />
                    {loggingOut ? t("loggingOut") : t("logout")}
                  </button>
                </DesktopPopover>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            {showHeaderAddButton ? (
              <button
                className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-[#0e7a4f] px-3 text-[0.875rem] font-medium text-white transition active:brightness-110 md:h-10 md:px-4 md:text-sm md:font-semibold md:hover:bg-[#11945f]"
                onClick={() => openAddTransactionModal()}
                type="button"
              >
                <Plus className="h-4 w-4" />
                {t("addAsset")}
              </button>
            ) : null}

            <MobileIconButton
              ariaLabel={t("search")}
              onClick={() => {
                setIsMobileMenuOpen(false);
                toggleDropdown("search-mobile");
              }}
            >
              <Search className="h-5 w-5" />
            </MobileIconButton>

            <MobileIconButton
              ariaLabel={t("notifications")}
              onClick={() => {
                setIsMobileMenuOpen(false);
                toggleDropdown("notifications");
              }}
            >
              <Bell className="h-5 w-5" />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full border border-[#09090b] bg-emerald-500" />
            </MobileIconButton>

            <MobileIconButton
              active={isMobileMenuOpen}
              ariaLabel={isMobileMenuOpen ? t("closeMenu") : t("openMenu")}
              onClick={() => {
                setActiveDropdown(null);
                setIsMobileMenuOpen((current) => !current);
              }}
              testId="mobile-menu-btn"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </MobileIconButton>
          </div>
        </div>

        {activeDropdown === "search-mobile" ? (
          <div className="border-b border-zinc-800 bg-[#09090b] px-4 py-4 lg:hidden">
            <div className="mx-auto max-w-[1440px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  autoFocus
                  className="h-11 w-full rounded-xl border border-zinc-700 bg-[#121214] pl-10 pr-4 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder={t("searchPlaceholder")}
                  type="text"
                  value={searchValue}
                />
              </div>
            </div>
          </div>
        ) : null}

        {activeDropdown === "notifications" ? (
          <div className="border-b border-zinc-800 bg-[#09090b] px-4 py-4 lg:hidden">
            <div className="mx-auto max-w-[1440px]">
              <h4 className="mb-3 text-sm font-bold text-zinc-50">{t("notifications")}</h4>
              <NotificationItem />
            </div>
          </div>
        ) : null}

      </header>

      {isMobileMenuOpen ? (
        <>
          <button
            aria-label={t("closeMenu")}
            className="fixed inset-0 z-[59] bg-black/70 backdrop-blur-[2px] lg:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
            type="button"
          />
          <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#0b0c10] pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] text-white lg:hidden">
            <div className="min-h-full px-4">
              <div className="flex min-h-[72px] items-center gap-3 border-b border-zinc-800/60 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/18 text-[0.8125rem] font-bold text-emerald-400">
                  {displayInitial}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.875rem] font-semibold text-zinc-50">{displayName}</p>
                  <p className="mt-0.5 truncate text-[0.75rem] text-zinc-500">{displayEmail}</p>
                </div>
                <button
                  aria-label={t("closeProfile")}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition active:bg-zinc-800 active:text-white"
                  onClick={() => setIsMobileMenuOpen(false)}
                  type="button"
                >
                  <X className="h-[18px] w-[18px]" />
                </button>
              </div>

              <ProfileSectionLabel>{t("preferences")}</ProfileSectionLabel>
              <div>
                <ProfileLanguageRow
                  activeLocale={locale}
                  icon={<Languages className="h-[18px] w-[18px]" />}
                  label={tLang("label")}
                  onSelect={handleLocaleChange}
                  optionLabel={(code) => tLang(code)}
                />
                <ProfileRow
                  icon={<Coins className="h-[18px] w-[18px]" />}
                  label={tPrefs("baseCurrency")}
                  onClick={() => handleMobileNavigation("/settings/account")}
                  value={tPrefs(`currency.${baseCurrency}`)}
                />
                <ProfileRow
                  icon={<Moon className="h-[18px] w-[18px]" />}
                  label={t("theme")}
                  onClick={() => handleMobileNavigation("/settings/preferences")}
                  value={t("themeDark")}
                />
              </div>

              <ProfileSectionLabel>{t("account")}</ProfileSectionLabel>
              <div>
                <ProfileRow
                  icon={<User className="h-[18px] w-[18px]" />}
                  label={t("email")}
                  onClick={() => handleMobileNavigation("/settings/account")}
                  value={displayEmail}
                />
                <ProfileRow
                  icon={<Key className="h-[18px] w-[18px]" />}
                  label={t("changePassword")}
                  onClick={() => handleMobileNavigation("/settings/security")}
                  value={t("password")}
                />
                <ProfileRow
                  icon={<ShieldCheck className="h-[18px] w-[18px]" />}
                  label={t("securityShort")}
                  onClick={() => handleMobileNavigation("/settings/security")}
                  value={t("configure")}
                />
              </div>

              <ProfileSectionLabel>{t("support")}</ProfileSectionLabel>
              <div>
                <ProfileRow icon={<FileText className="h-[18px] w-[18px]" />} label={t("faq")} />
                <ProfileRow icon={<FileText className="h-[18px] w-[18px]" />} label={t("terms")} />
                <ProfileRow icon={<FileText className="h-[18px] w-[18px]" />} label={t("policy")} />
              </div>

              <div className="mt-4">
                <button
                  className="flex min-h-12 w-full items-center gap-3 border-t border-zinc-800/60 py-2.5 text-left text-[0.875rem] font-medium text-rose-500 transition active:bg-rose-500/10"
                  data-testid="logout-button"
                  disabled={loggingOut}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    void handleLogout();
                  }}
                  type="button"
                >
                  <LogOut className="h-[18px] w-[18px] shrink-0" />
                  <span>{loggingOut ? t("loggingOut") : t("logoutShort")}</span>
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      <div className="mx-auto max-w-[1440px] px-3 py-2 pb-24 md:px-6 md:py-6 md:pb-28 lg:px-8 lg:pb-6">
        {children}
      </div>

      <nav data-testid="bottom-navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#262D3D] bg-[#0F1116]/95 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] pt-2 backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-[1440px] grid-cols-4 gap-2">
          {mobileBottomNav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const ItemIcon = item.icon;

            if (item.comingSoon) {
              return (
                <div
                  className="flex min-h-[4rem] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-center opacity-35"
                  key={item.href}
                >
                  <ItemIcon className="h-5 w-5 text-[#7D8596]" />
                  <span className="text-[0.6875rem] font-medium text-[#7D8596]">{tNav(item.mobileLabelKey)}</span>
                </div>
              );
            }

            return (
              <button
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[4rem] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-center transition ${
                  active
                    ? "bg-[#151922] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]"
                    : "text-[#7D8596] hover:bg-[#151922] hover:text-[#B0B6C3]"
                }`}
                data-testid={`nav-${item.href.slice(1)}`}
                key={item.href}
                onClick={() => handleMobileNavigation(item.href)}
                type="button"
              >
                <ItemIcon className={`h-5 w-5 ${active ? "text-[#2ee59d]" : ""}`} />
                <span className="text-[0.6875rem] font-medium">{tNav(item.mobileLabelKey)}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AddTransactionModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={async () => {
          window.dispatchEvent(new Event("portfolio:refresh"));
          await refreshPortfolioTotal(true);
          router.refresh();
        }}
        portfolioAssetType={addModalConfig.portfolioAssetType}
        portfolioName={addModalConfig.portfolioName}
        targetPortfolio={addModalConfig.targetPortfolio}
        requireAssetTypeSelection={addModalConfig.requireAssetTypeSelection ?? true}
        skipSourceChooser={addModalConfig.skipSourceChooser ?? false}
        suggestedAssets={addModalConfig.suggestedAssets}
      />
    </div>
    </AddTransactionModalProvider>
  );
}

function DesktopBalanceSummary({
  summary,
  onAddAsset,
  showAddButton,
  showBalance,
}: {
  summary: {
    total: string;
    changeValue: string;
    changePercent: string;
    positive: boolean;
  } | null;
  onAddAsset: () => void;
  showAddButton: boolean;
  showBalance: boolean;
}) {
  const t = useTranslations("shell");
  return (
    <div className={`mr-1 hidden h-10 items-center rounded-xl p-1 lg:flex ${showBalance ? "xl:border xl:border-zinc-800 xl:bg-[#121214]" : ""}`}>
      {/* The balance cluster is the widest item in the right group and, in the
          tight lg band, it squeezed the nav until "Portafolio"/"Transacciones"
          clipped. It is redundant there with the dashboard's BALANCE NETO card,
          so it shows only from xl; "+ Activo" stays available at lg. On the
          dashboard and portfolio routes it is hidden outright (showBalance=false):
          those pages already headline Balance / Rendimiento total / Total
          invertido, and dropping it here frees the width the nav tabs need so
          they stop being clipped. */}
      {showBalance ? (
        <div className="hidden px-2 xl:block">
          <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">{t("balanceTotal")}</p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="tabular-nums text-sm font-medium text-zinc-50">
              {summary?.total ?? "$0.00"}
            </span>
            <SummaryPill summary={summary} />
          </div>
        </div>
      ) : null}
      {showAddButton ? (
        <button
          className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-lg bg-emerald-500 px-2.5 text-xs font-medium leading-none text-zinc-950 transition hover:bg-emerald-400"
          onClick={onAddAsset}
          type="button"
        >
          {t("addAssetButton")}
        </button>
      ) : null}
    </div>
  );
}

function SummaryPill({
  summary,
}: {
  summary: {
    changeValue: string;
    changePercent: string;
    positive: boolean;
  } | null;
}) {
  const positive = summary?.positive !== false;
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold ${
        positive ? "bg-[#103427] text-[#24d58f]" : "bg-[#30171d] text-[#ff5d73]"
      }`}
    >
      {summary ? `${summary.changeValue} ${summary.changePercent}` : "+$0.00 +0.00%"}
    </span>
  );
}

function DesktopIconButton({
  children,
  active = false,
  ariaLabel,
  onClick,
}: {
  children: ReactNode;
  active?: boolean;
  ariaLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={ariaLabel}
      className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
        active
          ? "bg-zinc-800 text-zinc-50"
          : "text-zinc-400 hover:bg-zinc-900/80 hover:text-zinc-50"
      }`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function MobileIconButton({
  children,
  active = false,
  ariaLabel,
  onClick,
  testId,
}: {
  children: ReactNode;
  active?: boolean;
  ariaLabel: string;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      aria-label={ariaLabel}
      className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl transition md:h-10 md:w-10 ${
        active
          ? "bg-[#262D3D] text-white"
          : "bg-[#151922] text-[#B0B6C3] hover:bg-[#1B2130] hover:text-white"
      }`}
      data-testid={testId}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function DesktopPopover({
  children,
  wide = false,
}: {
  children: ReactNode;
  align?: "right";
  wide?: boolean;
}) {
  return (
    <div
      className={`absolute right-0 top-full z-50 mt-2 rounded-2xl border border-zinc-800 bg-[#121214] py-2 shadow-2xl ${
        wide ? "w-80" : "w-64"
      }`}
    >
      {children}
    </div>
  );
}

function PopoverSectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-zinc-600">
      {children}
    </div>
  );
}

function PopoverAction({
  children,
  active = false,
  disabled = false,
  hint,
  onClick,
  testId,
}: {
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  hint?: string;
  onClick?: () => void;
  testId?: string;
}) {
  return (
    <button
      aria-pressed={active}
      className={`mx-2 flex w-[calc(100%-1rem)] items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
        active
          ? "bg-zinc-800/50 text-zinc-50"
          : disabled
            ? "cursor-not-allowed text-zinc-500"
            : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-50"
      }`}
      data-testid={testId}
      disabled={disabled && !active}
      onClick={onClick}
      type="button"
    >
      <span>{children}</span>
      {hint ? <span className="text-[11px] text-zinc-500">{hint}</span> : null}
    </button>
  );
}

function PopoverLink({
  children,
  href,
}: {
  children: ReactNode;
  href: string;
}) {
  return (
    <a
      className="flex items-center gap-3 px-4 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800/50 hover:text-zinc-50"
      href={href}
    >
      {children}
    </a>
  );
}

function NotificationItem() {
  const t = useTranslations("shell.sampleNotification");
  return (
    <div className="flex gap-3 rounded-xl border border-zinc-800/40 bg-[#121214] px-4 py-3">
      <div className="mt-0.5 h-fit rounded-full border border-zinc-800 bg-zinc-900 p-1.5">
        <ArrowUpRight className="h-4 w-4 text-emerald-500" />
      </div>
      <div>
        <p className="text-sm font-medium text-zinc-50">{t("title")}</p>
        <p className="mt-0.5 text-xs text-zinc-400">{t("body")}</p>
        <p className="mt-1 text-[11px] text-zinc-500">{t("time")}</p>
      </div>
    </div>
  );
}

function ProfileSectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-zinc-600">
      {children}
    </p>
  );
}

function ProfileRow({
  icon,
  label,
  onClick,
  value,
}: {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  value?: string;
}) {
  return (
    <button
      className="flex min-h-12 w-full items-center gap-3 border-b border-zinc-800/60 py-2.5 text-left last:border-b-0 active:bg-zinc-900/70"
      onClick={onClick}
      type="button"
    >
      <span className="shrink-0 text-zinc-500">{icon}</span>
      <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium text-zinc-100">{label}</span>
      {value ? <span className="max-w-[48%] truncate text-right text-[0.8125rem] text-zinc-500">{value}</span> : null}
      <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-zinc-700" />
    </button>
  );
}

function ProfileLanguageRow({
  activeLocale,
  icon,
  label,
  onSelect,
  optionLabel,
}: {
  activeLocale: string;
  icon: ReactNode;
  label: string;
  onSelect: (locale: AppLocale) => void;
  optionLabel: (locale: AppLocale) => string;
}) {
  return (
    <div className="flex min-h-12 w-full items-center gap-3 border-b border-zinc-800/60 py-2.5">
      <span className="shrink-0 text-zinc-500">{icon}</span>
      <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium text-zinc-100" id="mobile-language-label">
        {label}
      </span>
      <div
        aria-labelledby="mobile-language-label"
        className="inline-flex shrink-0 items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
        data-testid="mobile-language-switcher"
        role="group"
      >
        {routing.locales.map((code) => {
          const active = code === activeLocale;
          return (
            <button
              aria-label={optionLabel(code)}
              aria-pressed={active}
              className={`min-h-8 rounded-md px-3 text-xs font-semibold uppercase tracking-[0.08em] transition ${
                active ? "bg-emerald-500 text-[#04120c]" : "text-zinc-400 active:bg-zinc-800 active:text-white"
              }`}
              data-testid={`mobile-locale-option-${code}`}
              key={code}
              onClick={() => onSelect(code)}
              type="button"
            >
              {code}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NavBadge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#c4cede]">
      {children}
    </span>
  );
}


function buildPrimaryNav(_marketsEnabled: boolean): NavItem[] {
  return [
    {
      href: "/dashboard",
      labelKey: "dashboard",
      mobileLabelKey: "dashboardShort",
      icon: Home,
    },
    {
      href: "/mercados",
      labelKey: "markets",
      mobileLabelKey: "markets",
      icon: LineChart,
      comingSoon: true,
    },
    {
      href: "/portfolio",
      labelKey: "portfolio",
      mobileLabelKey: "portfolio",
      icon: Briefcase,
      badge: getPortfolioNavBadge(),
    },
    {
      href: "/transactions",
      labelKey: "transactions",
      mobileLabelKey: "transactionsShort",
      icon: ArrowLeftRight,
    },
  ];
}

function buildMobileBottomNav(marketsEnabled: boolean) {
  return buildPrimaryNav(marketsEnabled).filter((item) =>
    item.href === "/dashboard" ||
    item.href === "/mercados" ||
    item.href === "/portfolio" ||
    item.href === "/transactions",
  ).slice(0, 4);
}
