import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { PortfolioEntry } from "@/features/portfolio/types/portfolio.types";
import { scopedPath, scopeKey } from "@/features/portfolios/model/portfolio.rules";
import type { PortfolioScope } from "@/features/portfolios/model/portfolio.types";

const PORTFOLIO_CACHE_TTL_MS = 1500;

type CacheSlot = { data: PortfolioEntry[] | null; at: number; inFlight: Promise<PortfolioEntry[]> | null };

// One slot per scope (ADR-0052 F3): switching portfolio must never serve the
// previous portfolio's positions from this short dedupe cache.
const slots = new Map<string, CacheSlot>();

function slotFor(key: string) {
  let slot = slots.get(key);
  if (!slot) {
    slot = { data: null, at: 0, inFlight: null };
    slots.set(key, slot);
  }
  return slot;
}

/**
 * `GET /me/portfolio`. With `scope` the positions of that portfolio (or the
 * aggregated Overview); without it the backend answers for Overview, which is
 * what pages outside the workspace manager want.
 */
export async function getPortfolio(options: { force?: boolean; scope?: PortfolioScope } = {}) {
  const { force = false, scope } = options;
  const slot = slotFor(scope ? scopeKey(scope) : "unscoped");
  const now = Date.now();

  if (!force) {
    if (slot.data && now - slot.at < PORTFOLIO_CACHE_TTL_MS) return slot.data;
    if (slot.inFlight) return slot.inFlight;
  }

  const request = apiRequest<PortfolioEntry[]>(scopedPath(endpoints.portfolio.me, scope), { auth: true, method: "GET" })
    .then((data) => {
      slot.data = data;
      slot.at = Date.now();
      return data;
    })
    .finally(() => {
      slot.inFlight = null;
    });

  slot.inFlight = request;
  return request;
}

export function invalidatePortfolioCache() {
  slots.clear();
}
