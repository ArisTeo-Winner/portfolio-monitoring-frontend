import { encodeBmvSymbol } from "@/lib/utils/currency";

export const endpoints = {
  // Spring Boot backend endpoints (called server-side by the BFF route handlers,
  // and directly by the API client for authorized data requests).
  auth: {
    login: "/api/v1/auth/login",
    register: "/api/v1/users/register",
    logout: "/api/v1/auth/logout",
    refresh: "/api/v1/tokens/refresh",
    // Password recovery (GBM contract). `forgot` always answers 202 (no account
    // enumeration); the email links to {FRONTEND_BASE}/{locale}/reset-password?token=…
    // `reset` consumes the single-use token and returns 204, revoking all refresh
    // tokens so the user must sign in again. Replaces the retired no-op
    // /api/v1/users/password/reset stub.
    passwordForgot: "/api/v1/auth/password/forgot",
    passwordReset: "/api/v1/auth/password/reset",
    // Email verification magic link (Part B). Public, no Bearer: the email's
    // "Verificar mi correo" button lands on {FRONTEND_BASE}/{locale}/verify-email?token=…
    // which posts the token here. 204 (also when already verified); 400
    // EMAIL_VERIFICATION_LINK_INVALID (invalid/expired/used) or VALIDATION_ERROR
    // (malformed token) — both treated as an unusable link; 429 + Retry-After.
    // Single-use, 15-min TTL, tied to the OTP (using one burns the other). Does
    // NOT log the user in. Called server-side via the BFF proxy below.
    emailVerifyLink: "/api/v1/auth/email/verify-link",
  },
  // ADR-0060 / backend ADR-0058 secure account deletion (account-deletion.v1).
  // Multi-step: phrase → email OTP challenge → confirm (code OR magic link) →
  // DELETION_PENDING with a 14-day grace window; plus a public cancel link.
  // Authenticated steps carry the Bearer token; the two link steps are public and
  // forward only { token }. Called server-side by the BFF proxies below.
  accountDeletion: {
    // POST { confirmation, locale } → 202 CHALLENGE_SENT; GET → 200 ChallengeSent | 204.
    request: "/api/v1/me/account/deletion",
    resend: "/api/v1/me/account/deletion/resend",
    // POST { code } → 202 DELETION_PENDING { scheduledFor, gracePeriodDays }.
    confirm: "/api/v1/me/account/deletion/confirm",
    // Public POST { token } (43-char base64url) → 202 DELETION_PENDING.
    confirmLink: "/api/v1/auth/account-deletion/confirm-link",
    // Public POST { token } → 204 (account back to ACTIVE; does NOT sign in).
    cancel: "/api/v1/auth/account-deletion/cancel",
  },
  // First-party BFF route handlers (src/app/api/auth/*), same-origin. These own
  // the `cpm.rt` HttpOnly cookie; the browser talks to these, never to the
  // backend origin, for the token lifecycle.
  bff: {
    login: "/api/auth/login",
    refresh: "/api/auth/refresh",
    logout: "/api/auth/logout",
    // Password-recovery proxies (src/app/api/auth/password/*). Public, no cookie.
    passwordForgot: "/api/auth/password/forgot",
    passwordReset: "/api/auth/password/reset",
    // Email verification magic-link proxy (src/app/api/auth/email/verify-link).
    // Public, no cookie; forwards ONLY { token } to the backend, never logs it,
    // and propagates Retry-After on 429.
    emailVerifyLink: "/api/auth/email/verify-link",
    // Same-origin proxy for the transactions list — forwards to the backend and
    // enriches crypto logoUrl server-side (src/app/api/me/transactions/route.ts).
    transactions: "/api/me/transactions",
    // Optional same-origin proxy for market status — only needed for a cross-origin
    // landing or edge caching; the app calls the backend directly (CORS allows it).
    marketStatus: "/api/market/status",
    // ADR-0041 same-origin proxy for the stock quote. The backend returns the
    // price as plain text with the quote currency in the `X-Quote-Currency`
    // header (MXN for XMEX, USD for US, GBP for London). That header is NOT in
    // the backend's CORS Access-Control-Expose-Headers, so the browser cannot
    // read it on a direct cross-origin call — this proxy reads it server-side
    // and returns { price, currency } as JSON.
    stock: "/api/marketdata/stock",
    // ADR-0049/0051 terminology bundle. Public: called without token or cookies.
    terminology: "/api/terminology",
    // ADR-0060 account-deletion same-origin proxies. The authenticated steps
    // (request/resend/confirm) attach the Bearer and reach the backend via these;
    // `confirm` drops the `cpm.rt` cookie on 202 (all sessions revoked). The two
    // link proxies are public and forward only { token }; `confirmLink` also drops
    // the cookie on 202 in case the link is opened in the logged-in browser.
    accountDeletion: "/api/me/account/deletion",
    accountDeletionResend: "/api/me/account/deletion/resend",
    accountDeletionConfirm: "/api/me/account/deletion/confirm",
    accountDeletionConfirmLink: "/api/auth/account-deletion/confirm-link",
    accountDeletionCancel: "/api/auth/account-deletion/cancel",
  },
  users: {
    me: "/api/v1/users/me",
  },
  // Email verification (session-based, Bearer; contract confirmed 2026-12-17).
  // `emailVerify` consumes a 6-digit OTP (204; 400 EMAIL_VERIFICATION_CODE_INVALID;
  // 429 EMAIL_VERIFY_RATE_LIMIT_EXCEEDED + Retry-After). `emailVerifyResend`
  // issues a fresh code (202 always; 429 + Retry-After, max 3/hour). The magic
  // link (Part B) is public and lives under `auth.emailVerifyLink`, reached
  // through the `bff.emailVerifyLink` same-origin proxy.
  email: {
    verify: "/api/v1/me/email/verify",
    verifyResend: "/api/v1/me/email/verify/resend",
  },
  settings: {
    account: "/api/v1/users/me",
    changePassword: "/api/v1/users/password/change",
    sessions: "/api/v1/me/sessions",
    session: (sessionId: string) => `/api/v1/me/sessions/${encodeURIComponent(sessionId)}`,
    preferences: "/api/v1/me/preferences",
  },
  // ADR-0052 user-defined portfolio workspaces (proposed contract, F1 pending).
  portfolios: {
    list: "/api/v1/me/portfolios",
    byId: (id: string) => `/api/v1/me/portfolios/${encodeURIComponent(id)}`,
    order: "/api/v1/me/portfolios/order",
    default: "/api/v1/me/portfolios/default",
    restore: (id: string) => `/api/v1/me/portfolios/${encodeURIComponent(id)}/restore`,
  },
  portfolio: {
    me: "/api/v1/me/portfolio",
    // ADR-0014 portfolio-wide Total Return aggregate (scope ALL, no params).
    summary: "/api/v1/me/portfolio/summary",
    bySymbol: (symbol: string) => `/api/v1/me/portfolio/${encodeBmvSymbol(symbol)}`,
    holdingsPerformance: (portfolioId: string) =>
      `/api/v1/me/portfolio/${encodeURIComponent(portfolioId)}/holdings-performance`,
    history: "/api/v1/me/portfolio/history",
    // ADR-0011 read-only split equivalence calculator (never persists).
    splitPreview: "/api/v1/me/portfolio/split-preview",
    assetHistory: (symbol: string) =>
      `/api/v1/me/portfolio/assets/${encodeURIComponent(symbol)}/history`,
    assetMarkers: (symbol: string) =>
      `/api/v1/me/portfolio/assets/${encodeURIComponent(symbol)}/markers`,
    cetesMarkToMarket: (transactionId: string) =>
      `/api/v1/portfolio/cetes/${encodeURIComponent(transactionId)}/mark-to-market`,
  },
  transactions: {
    me: "/api/v1/me/transactions",
    byId: (transactionId: string) => `/api/v1/me/transactions/${transactionId}`,
    details: (transactionId: string) => `/api/v1/me/transactions/details/${transactionId}`,
    buy: "/api/v1/me/transactions/buy",
    sell: "/api/v1/me/transactions/sell",
    transfer: "/api/v1/me/transactions/transfer",
    dividend: "/api/v1/me/transactions/dividend",
  },
  // ADR-0029 "Mis Dividendos" — the authenticated user's RECEIVED dividends with
  // their own amounts (gross/tax/net), not the public per-symbol /growth history.
  // ROLE_USER, scope enforced by the backend; private, cacheable ~5 min.
  dividends: {
    mine: "/api/v1/me/dividends",
  },
  // ADR-0012 market status. Public (no auth); computed from the backend's official
  // BMV/BIVA + NYSE calendars. `calendar` is the per-code detail for the Mercados page.
  market: {
    status: "/api/v1/market/status",
    calendar: (code: string) => `/api/v1/market/${encodeURIComponent(code)}/calendar`,
    // ADR-0014 dividend growth (public, cacheable ~1h). CAGR values are fractions.
    dividendGrowth: (symbol: string) => `/api/v1/market/dividends/${encodeURIComponent(symbol)}/growth`,
  },
  assets: {
    search: "/api/v1/assets/search",
    popular: "/api/v1/assets/popular",
    byType: "/api/v1/assets",
  },
  marketdata: {
    cryptoPrice: (symbol: string) => `/api/v1/crypto/${symbol}/price`,
    // ADR-0041: optional `mic` (ISO 10383) routes the quote to a specific listing
    // (e.g. XMEX → BMV in MXN). Omitted → unchanged behavior (US chain, by ticker).
    stockPrice: (symbol: string, mic?: string | null) =>
      `/api/v1/marketdata/stock?symbol=${encodeURIComponent(symbol)}${mic ? `&mic=${encodeURIComponent(mic)}` : ""}`,
    bmvHistorical: (symbol: string, from: string, to: string) =>
      `/api/v1/marketdata/bmv/historical/${encodeBmvSymbol(symbol)}?from=${from}&to=${to}`,
    usdMxnRate: "/api/v1/marketdata/fx/usdmxn",
    banxicoCetesCurve: "/api/v1/marketdata/banxico/cetes/curve",
  },
  brokerImport: {
    // Channel 1 — GBM monthly account statement (MXN). One file per month.
    // Multipart field `file`; returns a single async job.
    statements: "/api/v1/me/broker/gbm/statements",
    // Channel 2 — DriveWealth trade confirmations (USD). Multiple files, one
    // per trading day. Multipart field `files`; returns one job per file.
    drivewealthConfirmations: "/api/v1/me/broker/gbm/drivewealth-confirmations",
    // Auto-detects the broker from each uploaded PDF (1..N files). Returns 202
    // with one async job per file.
    upload: "/api/v1/me/broker/gbm/import",
    jobs: "/api/v1/me/broker/gbm/import-jobs",
    job: (jobId: string) => `/api/v1/me/broker/gbm/import-jobs/${encodeURIComponent(jobId)}`,
    retry: (jobId: string) => `/api/v1/me/broker/gbm/import-jobs/${encodeURIComponent(jobId)}/retry`,
  },
};
