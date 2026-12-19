import { describe, expect, it } from "vitest";
import { createTermLookup, inSentence, isConceptId, isConceptIdFormat } from "..";
import { makeBundle } from "./fixtures";

describe("isConceptId (servable registry, ADR-0051 C2)", () => {
  it("accepts an approved concept", () => {
    expect(isConceptId("fin.pnl.allTime")).toBe(true);
  });

  it("rejects a well-formed draft or unknown concept", () => {
    expect(isConceptId("fin.corporateAction.split")).toBe(false); // draft in registry 1.1.0
    expect(isConceptId("fin.does.notExist")).toBe(false);
  });
});

describe("isConceptIdFormat (ADR-0051 S4)", () => {
  it.each(["fin.pnl.allTime", "fin.portfolio", "fin.corporateAction.split"])("accepts %s", (id) => {
    expect(isConceptIdFormat(id)).toBe(true);
  });

  it.each([
    ["no prefix", "pnl.allTime"],
    ["uppercase segment start", "fin.Pnl"],
    ["path traversal", "fin.pnl/../../admin"],
    ["encoded slash", "fin.pnl%2Fx"],
    ["markup", "fin<script>"],
    ["trailing dot", "fin.pnl."],
    ["too long", `fin.${"a".repeat(100)}`],
    ["not a string", 42],
  ])("rejects %s", (_label, value) => {
    expect(isConceptIdFormat(value)).toBe(false);
    expect(isConceptId(value)).toBe(false);
  });
});

describe("createTermLookup", () => {
  const lookup = createTermLookup(makeBundle());

  it("returns label, short and definition as plain text", () => {
    expect(lookup.label("fin.pnl.allTime")).toBe("Ganancia/pérdida total");
    expect(lookup.short("fin.pnl.allTime")).toBe("G/P total");
    expect(lookup.definition("fin.pnl.allTime")).toBe(
      "Resultado acumulado desde la primera operación.",
    );
  });

  it("falls back from short to label", () => {
    const bundle = makeBundle();
    bundle.terms["fin.pnl.allTime"] = {
      ...bundle.terms["fin.pnl.allTime"],
      short: null,
    };
    expect(createTermLookup(bundle).short("fin.pnl.allTime")).toBe(
      "Ganancia/pérdida total",
    );
  });

  it("returns undefined for unknown, invalid or prototype keys — never the raw id", () => {
    expect(lookup.label("fin.unknown" as never)).toBeUndefined();
    expect(lookup.label("fin<x>" as never)).toBeUndefined();
    expect(lookup.term("fin.constructor" as never)).toBeUndefined();
    expect(lookup.term("__proto__" as never)).toBeUndefined();
  });

  it("is safe with no bundle (service down, no snapshot)", () => {
    expect(createTermLookup(null).label("fin.pnl.allTime")).toBeUndefined();
  });
});

describe("inSentence", () => {
  it.each([
    ["Costo promedio", "costo promedio"],
    ["Average cost", "average cost"],
    ["ETF de renta fija", "ETF de renta fija"],
    ["ISR", "ISR"],
    ["X", "x"],
  ])("%s → %s", (label, expected) => {
    expect(inSentence(label)).toBe(expected);
  });

  it("keeps undefined", () => {
    expect(inSentence(undefined)).toBeUndefined();
  });
});
