import { ApiError } from "@/lib/api/problem-details";
import { mockPortfoliosApi as api, resetMockPortfolios } from "../mock/mock-portfolios-api";
import { PORTFOLIO_ERROR_CODES } from "../model/portfolio.types";

// The F2 mock enforces the ADR-0052 business rules so the UI can be exercised
// before the backend exists; these tests pin that contract.

const generated = { type: "GENERATED" } as const;
let key = 0;
const create = (name: string) => api.create({ name, icon: generated, colorToken: 2 }, `k-${++key}`);

async function errorCode(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof ApiError ? { status: error.status, code: error.problem?.errorCode } : error;
  }
  throw new Error("expected a rejection");
}

beforeEach(() => resetMockPortfolios());

describe("mock portfolios API", () => {
  it("starts with one default portfolio", async () => {
    const list = await api.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ isDefault: true, includeInOverview: true, summary: null });
  });

  it("creates at the end, not as default, and replays the same idempotency key (R12)", async () => {
    const first = await api.create({ name: "Crypto", icon: generated, colorToken: 3 }, "same");
    const replay = await api.create({ name: "Crypto", icon: generated, colorToken: 3 }, "same");
    expect(replay.id).toBe(first.id);
    const list = await api.list();
    expect(list.map((p) => p.name)).toEqual(["Mi portafolio", "Crypto"]);
    expect(list[1].isDefault).toBe(false);
  });

  it("rejects a duplicate name case-insensitively with 409 (R1)", async () => {
    await create("Crypto");
    expect(await errorCode(create("  CRYPTO "))).toEqual({ status: 409, code: PORTFOLIO_ERROR_CODES.nameTaken });
  });

  it("never deletes the last portfolio (R3)", async () => {
    const [only] = await api.list();
    expect(await errorCode(api.remove(only.id))).toEqual({ status: 409, code: PORTFOLIO_ERROR_CODES.lastPortfolio });
  });

  it("moves the default to the next portfolio when the default is deleted, and gives it back on restore (R4, R8)", async () => {
    const [seed] = await api.list();
    const other = await create("Crypto");
    await api.remove(seed.id);
    expect((await api.list()).map((p) => [p.id, p.isDefault])).toEqual([[other.id, true]]);

    await api.restore(seed.id);
    const list = await api.list();
    expect(list.map((p) => p.id)).toEqual([seed.id, other.id]); // back in its place
    expect(list.filter((p) => p.isDefault).map((p) => p.id)).toEqual([seed.id]); // exactly one
  });

  it("refuses to restore over a name taken meanwhile", async () => {
    const victim = await create("Crypto");
    await api.remove(victim.id);
    await create("crypto");
    expect(await errorCode(api.restore(victim.id))).toEqual({ status: 409, code: PORTFOLIO_ERROR_CODES.nameTaken });
  });

  it("answers 404, never 403, for an unknown id (R10)", async () => {
    expect(await errorCode(api.update("pf-nope", { name: "x" }))).toEqual({ status: 404, code: PORTFOLIO_ERROR_CODES.notFound });
  });

  it("reorders and switches the default keeping exactly one", async () => {
    const [seed] = await api.list();
    const b = await create("B");
    await api.reorder([b.id, seed.id]);
    await api.setDefault(b.id);
    const list = await api.list();
    expect(list.map((p) => p.id)).toEqual([b.id, seed.id]);
    expect(list.filter((p) => p.isDefault).map((p) => p.id)).toEqual([b.id]);
  });
});
