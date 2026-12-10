import { ApiError, localizedErrorMessage } from "@/lib/api/problem-details";
import { MAX_PORTFOLIOS, portfolioNameSchema, sortPortfolios } from "../model/portfolio.rules";
import {
  PORTFOLIO_ERROR_CODES,
  type CreatePortfolioRequest,
  type Portfolio,
  type UpdatePortfolioRequest,
} from "../model/portfolio.types";
import type { PortfoliosApi } from "../api/portfolios.api";

/**
 * In-browser stand-in for `/api/v1/me/portfolios` (ADR-0052 F2), enabled with
 * NEXT_PUBLIC_PORTFOLIOS_API_MOCK=true. It enforces the same rules the backend
 * will (R1–R4, R8, R12) so the UI meets realistic errors. State lives in memory
 * only: a reload starts again from the seed. Totals are `null` because nothing
 * can be scoped by portfolio until F1.
 */
type Row = Portfolio & { deletedAt: string | null; wasDefault: boolean };

const LATENCY_MS = 250;
const SEED: Row[] = [
  {
    id: "pf-mi-portafolio",
    name: "Mi portafolio",
    icon: { type: "GENERATED" },
    colorToken: 1,
    isDefault: true,
    includeInOverview: true,
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00Z",
    transactionCount: 0,
    positionCount: 0,
    summary: null,
    deletedAt: null,
    wasDefault: false,
  },
];

let rows: Row[] = structuredClone(SEED);
const idempotency = new Map<string, string>();

const delay = () => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
const active = () => sortPortfolios(rows.filter((r) => !r.deletedAt));
const strip = ({ deletedAt: _deletedAt, wasDefault: _wasDefault, ...portfolio }: Row): Portfolio => structuredClone(portfolio);

function fail(status: number, errorCode: string): never {
  throw new ApiError(status, localizedErrorMessage(status), { status, errorCode });
}

function find(id: string) {
  const row = rows.find((r) => r.id === id && !r.deletedAt);
  return row ?? fail(404, PORTFOLIO_ERROR_CODES.notFound); // R10: never 403
}

function assertName(name: string, selfId?: string) {
  const others = active().filter((r) => r.id !== selfId).map((r) => r.name);
  const parsed = portfolioNameSchema(others).safeParse(name);
  if (!parsed.success) {
    const taken = parsed.error.issues[0]?.message === "taken";
    fail(taken ? 409 : 400, taken ? PORTFOLIO_ERROR_CODES.nameTaken : "VALIDATION");
  }
  return parsed.data;
}

function renumber() {
  active().forEach((r, i) => { r.sortOrder = i; });
}

export const mockPortfoliosApi: PortfoliosApi = {
  async list() {
    await delay();
    return active().map(strip);
  },

  async create(body: CreatePortfolioRequest, idempotencyKey: string) {
    await delay();
    const replay = idempotency.get(idempotencyKey);
    if (replay) return strip(rows.find((r) => r.id === replay)!);
    if (active().length >= MAX_PORTFOLIOS) fail(409, PORTFOLIO_ERROR_CODES.limitReached);
    const name = assertName(body.name);
    const row: Row = {
      id: `pf-${crypto.randomUUID().slice(0, 8)}`,
      name,
      icon: body.icon,
      colorToken: body.colorToken,
      isDefault: active().length === 0,
      includeInOverview: true,
      sortOrder: active().length,
      createdAt: new Date().toISOString(),
      transactionCount: 0,
      positionCount: 0,
      summary: null,
      deletedAt: null,
      wasDefault: false,
    };
    rows.push(row);
    idempotency.set(idempotencyKey, row.id);
    return strip(row);
  },

  async update(id: string, body: UpdatePortfolioRequest) {
    await delay();
    const row = find(id);
    if (body.name !== undefined) row.name = assertName(body.name, id);
    if (body.icon !== undefined) row.icon = body.icon;
    if (body.colorToken !== undefined) row.colorToken = body.colorToken;
    if (body.includeInOverview !== undefined) row.includeInOverview = body.includeInOverview;
    return strip(row);
  },

  async reorder(ids: string[]) {
    await delay();
    const current = active();
    if (ids.length !== current.length || !current.every((r) => ids.includes(r.id))) fail(400, "VALIDATION");
    ids.forEach((id, i) => { find(id).sortOrder = i; });
  },

  async setDefault(id: string) {
    await delay();
    find(id);
    active().forEach((r) => { r.isDefault = r.id === id; }); // R4: exactly one
  },

  async remove(id: string) {
    await delay();
    const row = find(id);
    if (active().length === 1) fail(409, PORTFOLIO_ERROR_CODES.lastPortfolio); // R3
    row.deletedAt = new Date().toISOString();
    row.wasDefault = row.isDefault;
    if (row.isDefault) {
      row.isDefault = false;
      const next = active()[0];
      if (next) next.isDefault = true; // R4
    }
    renumber();
    // The real endpoint answers 200 { id, deletedAt }; the client does not need the body.
  },

  async restore(id: string) {
    await delay();
    const row = rows.find((r) => r.id === id && r.deletedAt);
    if (!row) fail(404, PORTFOLIO_ERROR_CODES.notFound);
    if (active().length >= MAX_PORTFOLIOS) fail(409, PORTFOLIO_ERROR_CODES.limitReached);
    if (active().some((r) => r.name.trim().toLocaleLowerCase() === row.name.trim().toLocaleLowerCase())) {
      fail(409, PORTFOLIO_ERROR_CODES.nameTaken);
    }
    // Back to its old position; the stored sortOrder is where it was when deleted.
    const list = active();
    list.splice(Math.min(row.sortOrder, list.length), 0, row);
    row.deletedAt = null;
    list.forEach((r, i) => { r.sortOrder = i; });
    if (row.wasDefault) {
      active().forEach((r) => { r.isDefault = r.id === id; }); // R4: it gets its star back
    }
    row.wasDefault = false;
    return strip(row);
  },
};

/** Test/dev helper: back to the seed. */
export function resetMockPortfolios() {
  rows = structuredClone(SEED);
  idempotency.clear();
}
