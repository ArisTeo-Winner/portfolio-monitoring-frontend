import { z } from "zod";
import type { Portfolio, PortfolioScope } from "./portfolio.types";

export const MAX_PORTFOLIOS = 50; // R2
export const MAX_NAME_LENGTH = 40; // R1
export const SEARCH_THRESHOLD = 8; // ADR-0052 §4.1
export const PORTFOLIO_COLOR_COUNT = 12;

/**
 * Closed palette (R11). Hex values live here only because SVG fills and inline
 * styles cannot use Tailwind classes; names are catalog keys
 * (`portfolioWorkspaces.colors.<n>`) for the accessible label.
 */
export const PORTFOLIO_COLORS: Record<number, string> = {
  1: "#17c784", 2: "#3b82f6", 3: "#f59e0b", 4: "#ef4444", 5: "#8b5cf6", 6: "#06b6d4",
  7: "#ec4899", 8: "#84cc16", 9: "#f97316", 10: "#14b8a6", 11: "#64748b", 12: "#eab308",
};

export const PORTFOLIO_EMOJIS = ["💼", "🏦", "📈", "🌱", "🎯", "🛡️", "⚡", "🏠", "🎓", "🧭", "💎", "🔭"] as const;

// R1 rejects control characters on purpose.
const FORBIDDEN_NAME_CHARS = /[<>\u0000-\u001f\u007f]/;

const normalizeName = (name: string) => name.trim().toLocaleLowerCase();

/**
 * R1 name rules. Messages are catalog keys under `portfolioWorkspaces.form.errors`.
 * `takenNames` are the other active portfolios' names (exclude the one being edited).
 */
export function portfolioNameSchema(takenNames: readonly string[]) {
  const taken = new Set(takenNames.map(normalizeName));
  return z
    .string()
    .trim()
    .min(1, "required")
    .max(MAX_NAME_LENGTH, "tooLong")
    .refine((value) => !FORBIDDEN_NAME_CHARS.test(value), "forbiddenChars")
    .refine((value) => !taken.has(normalizeName(value)), "taken");
}

export function portfolioFormSchema(takenNames: readonly string[]) {
  return z.object({
    name: portfolioNameSchema(takenNames),
    icon: z.discriminatedUnion("type", [
      z.object({ type: z.literal("GENERATED") }),
      z.object({ type: z.literal("EMOJI"), emoji: z.enum(PORTFOLIO_EMOJIS) }),
    ]),
    colorToken: z.number().int().min(1).max(PORTFOLIO_COLOR_COUNT),
  });
}

export type PortfolioFormValues = z.infer<ReturnType<typeof portfolioFormSchema>>;

/** First free "base n" name, used as the suggested name in the create form. */
export function suggestPortfolioName(base: string, portfolios: readonly Pick<Portfolio, "name">[]) {
  const taken = new Set(portfolios.map((p) => normalizeName(p.name)));
  let n = portfolios.length + 1;
  while (taken.has(normalizeName(`${base} ${n}`))) n += 1;
  return `${base} ${n}`;
}

/** Next color in the palette, so consecutive portfolios do not look alike. */
export function suggestColorToken(portfolios: readonly unknown[]) {
  return (portfolios.length % PORTFOLIO_COLOR_COUNT) + 1;
}

export function sortPortfolios<T extends Pick<Portfolio, "sortOrder">>(portfolios: readonly T[]) {
  return [...portfolios].sort((a, b) => a.sortOrder - b.sortOrder);
}

// ── Scope (URL is the source of truth, ADR-0052 §8.1) ───────────────────────

export const SCOPE_PARAM = "portfolio";
export const OVERVIEW = "overview";

export function parseScope(raw: string | null | undefined): PortfolioScope | null {
  const value = raw?.trim();
  if (!value) return null;
  if (value === OVERVIEW) return OVERVIEW;
  // Ids are opaque; only accept URL-safe tokens so nothing odd reaches the API path.
  return /^[A-Za-z0-9_-]{1,64}$/.test(value) ? { portfolioId: value } : null;
}

export function serializeScope(scope: PortfolioScope) {
  return scope === OVERVIEW ? OVERVIEW : scope.portfolioId;
}

/**
 * Carries the active scope from the current query string onto another page's
 * href (open a holding, go back to the list), so leaving a page never drops the
 * portfolio the user is in. An absent or malformed scope adds nothing.
 */
export function withScope(href: string, currentSearch: string) {
  const scope = parseScope(new URLSearchParams(currentSearch).get(SCOPE_PARAM));
  if (!scope) return href;
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.set(SCOPE_PARAM, serializeScope(scope));
  return `${path}?${params.toString()}`;
}

/**
 * Adds `portfolioId` to an API path (ADR-0052 FDRS §2.1). Without a scope the
 * path is unchanged and the backend answers for Overview during the transition,
 * which is what pages outside the workspace manager (or with the flag off) want.
 */
export function scopedPath(path: string, scope: PortfolioScope | undefined) {
  if (!scope) return path;
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.set("portfolioId", serializeScope(scope));
  return `${base}?${params.toString()}`;
}

export function scopeKey(scope: PortfolioScope) {
  return serializeScope(scope);
}

export function isSameScope(a: PortfolioScope, b: PortfolioScope) {
  return serializeScope(a) === serializeScope(b);
}

/**
 * Resolution order (ADR-0052 §3.2): URL → default portfolio → overview.
 * `users.last_active_portfolio_id` slots in after the URL once F1 ships it.
 * Returns `invalid: true` when the URL named a portfolio the user does not have.
 */
export function resolveScope(
  fromUrl: PortfolioScope | null,
  portfolios: readonly Pick<Portfolio, "id" | "isDefault">[],
): { scope: PortfolioScope; invalid: boolean } {
  if (fromUrl === OVERVIEW) return { scope: OVERVIEW, invalid: false };
  if (fromUrl) {
    const exists = portfolios.some((p) => p.id === fromUrl.portfolioId);
    return exists ? { scope: fromUrl, invalid: false } : { scope: OVERVIEW, invalid: true };
  }
  const fallback = portfolios.find((p) => p.isDefault);
  return { scope: fallback ? { portfolioId: fallback.id } : OVERVIEW, invalid: false };
}
