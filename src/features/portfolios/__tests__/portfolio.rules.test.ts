import {
  MAX_NAME_LENGTH,
  OVERVIEW,
  parseScope,
  portfolioNameSchema,
  resolveScope,
  scopedPath,
  serializeScope,
  sortPortfolios,
  suggestPortfolioName,
  withScope,
} from "../model/portfolio.rules";
import { moveInOrder } from "../api/use-portfolios";

const issue = (result: ReturnType<ReturnType<typeof portfolioNameSchema>["safeParse"]>) =>
  result.success ? null : result.error.issues[0]?.message;

describe("portfolioNameSchema (R1)", () => {
  const schema = portfolioNameSchema(["Crypto", "Largo plazo"]);

  it("trims and accepts a free-form name: the system gives names no meaning", () => {
    expect(schema.parse("  Dividendos  ")).toBe("Dividendos");
    expect(schema.parse("GBM 💼")).toBe("GBM 💼");
  });

  it("rejects empty, too long, forbidden characters and taken names", () => {
    expect(issue(schema.safeParse("   "))).toBe("required");
    expect(issue(schema.safeParse("x".repeat(MAX_NAME_LENGTH + 1)))).toBe("tooLong");
    expect(issue(schema.safeParse("<script>"))).toBe("forbiddenChars");
    expect(issue(schema.safeParse("a\u0007b"))).toBe("forbiddenChars");
    expect(issue(schema.safeParse(" crypto "))).toBe("taken"); // case-insensitive
  });

  it("accepts exactly the maximum length", () => {
    expect(schema.safeParse("x".repeat(MAX_NAME_LENGTH)).success).toBe(true);
  });
});

describe("suggestPortfolioName", () => {
  it("numbers the base name past the ones in use", () => {
    expect(suggestPortfolioName("Portafolio", [])).toBe("Portafolio 1");
    expect(suggestPortfolioName("Portafolio", [{ name: "Portafolio 1" }, { name: "portafolio 2" }])).toBe("Portafolio 3");
  });
});

describe("scope in the URL", () => {
  it("parses overview, safe ids, and rejects anything else", () => {
    expect(parseScope("overview")).toBe(OVERVIEW);
    expect(parseScope("pf-abc_12")).toEqual({ portfolioId: "pf-abc_12" });
    expect(parseScope(null)).toBeNull();
    expect(parseScope("")).toBeNull();
    expect(parseScope("../etc")).toBeNull();
    expect(parseScope("<x>")).toBeNull();
  });

  it("round-trips through serializeScope", () => {
    expect(serializeScope(OVERVIEW)).toBe("overview");
    expect(serializeScope({ portfolioId: "pf-1" })).toBe("pf-1");
  });
});

describe("withScope: leaving a page keeps the active portfolio", () => {
  it("carries ?portfolio= onto a holding's detail and back to the list", () => {
    expect(withScope("/portfolio/BIMBOA", "?portfolio=pf-crypto")).toBe("/portfolio/BIMBOA?portfolio=pf-crypto");
    expect(withScope("/portfolio", "?portfolio=overview&type=STOCK")).toBe("/portfolio?portfolio=overview");
  });

  it("keeps the target's own query and adds nothing without a valid scope", () => {
    expect(withScope("/portfolio?tab=history", "?portfolio=pf-1")).toBe("/portfolio?tab=history&portfolio=pf-1");
    expect(withScope("/portfolio/BTC", "")).toBe("/portfolio/BTC");
    expect(withScope("/portfolio/BTC", "?portfolio=../x")).toBe("/portfolio/BTC");
  });
});

describe("resolveScope (ADR-0052 §3.2)", () => {
  const portfolios = [
    { id: "a", isDefault: false },
    { id: "b", isDefault: true },
  ];

  it("uses the URL when it names one of the user's portfolios", () => {
    expect(resolveScope({ portfolioId: "a" }, portfolios)).toEqual({ scope: { portfolioId: "a" }, invalid: false });
  });

  it("falls back to the default portfolio when the URL names nothing", () => {
    expect(resolveScope(null, portfolios)).toEqual({ scope: { portfolioId: "b" }, invalid: false });
  });

  it("lands on Overview and flags it when the portfolio is gone or not the user's", () => {
    expect(resolveScope({ portfolioId: "zzz" }, portfolios)).toEqual({ scope: OVERVIEW, invalid: true });
  });

  it("keeps an explicit Overview", () => {
    expect(resolveScope(OVERVIEW, portfolios)).toEqual({ scope: OVERVIEW, invalid: false });
  });
});

describe("ordering", () => {
  it("sorts by sortOrder without mutating the input", () => {
    const input = [{ sortOrder: 2 }, { sortOrder: 0 }, { sortOrder: 1 }];
    expect(sortPortfolios(input).map((p) => p.sortOrder)).toEqual([0, 1, 2]);
    expect(input[0].sortOrder).toBe(2);
  });

  it("moveInOrder swaps with the neighbour and returns every id", () => {
    const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(moveInOrder(list, "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveInOrder(list, "b", 1)).toEqual(["a", "c", "b"]);
    expect(moveInOrder(list, "a", -1)).toEqual(["a", "b", "c"]); // edge: unchanged
  });
});

describe("scopedPath (F3)", () => {
  it("adds portfolioId and keeps the path's own query", () => {
    expect(scopedPath("/api/v1/me/portfolio/history?range=1M", { portfolioId: "pf-1" })).toBe(
      "/api/v1/me/portfolio/history?range=1M&portfolioId=pf-1",
    );
    expect(scopedPath("/api/v1/me/portfolio", OVERVIEW)).toBe("/api/v1/me/portfolio?portfolioId=overview");
  });

  it("leaves the path alone without a scope", () => {
    expect(scopedPath("/api/v1/me/portfolio/summary", undefined)).toBe("/api/v1/me/portfolio/summary");
  });
});
