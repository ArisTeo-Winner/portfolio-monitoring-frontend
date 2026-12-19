// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEPRECATED_CONCEPTS,
  RETIRED_CONCEPTS,
  SERVABLE_CONCEPT_IDS,
  TERMINOLOGY_CONTRACT_VERSION,
} from "../generated/concept-ids";
import { parseTerminologyBundle } from "../contract";
import { makeBundle } from "./fixtures";

/**
 * ADR-0051 S2/C2 in CI: the vendored contract matches its SHA256SUMS and the
 * generated code matches the vendored registry. Fix by re-running
 * `npm run terminology:contract`, never by editing the files.
 */
const DIR = resolve(__dirname, "../../../../contracts/terminology");
const read = (file: string) => readFileSync(resolve(DIR, file));

type Concept = { id: string; status: string; replacedBy: string | null };
const registry = JSON.parse(read("terminology-concepts.v1.json").toString("utf8")) as { concepts: Concept[] };

describe("vendored terminology contract", () => {
  const sums = read("SHA256SUMS")
    .toString("utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split(/ [ *]/) as [string, string]);

  it("covers the three artifacts", () => {
    expect(sums.map(([, file]) => file).sort()).toEqual([
      "terminology-bundle.v1.schema.json",
      "terminology-concepts.v1.json",
      "terminology.v1.openapi.yaml",
    ]);
  });

  it.each(sums.map(([hex, file]) => [file, hex]))("%s matches its SHA-256 (LF bytes)", (file, hex) => {
    expect(createHash("sha256").update(read(file)).digest("hex")).toBe(hex);
  });

  it("generated concept IDs match the registry (approved | deprecated only)", () => {
    const servable = registry.concepts.filter((c) => c.status === "approved" || c.status === "deprecated");
    expect([...SERVABLE_CONCEPT_IDS]).toEqual(servable.map((c) => c.id));
    expect(Object.keys(DEPRECATED_CONCEPTS)).toEqual(
      registry.concepts.filter((c) => c.status === "deprecated").map((c) => c.id),
    );
    expect(Object.keys(RETIRED_CONCEPTS)).toEqual(
      registry.concepts.filter((c) => c.status === "retired").map((c) => c.id),
    );
  });

  it("contract version is the OpenAPI info.version", () => {
    const openapi = read("terminology.v1.openapi.yaml").toString("utf8");
    const infoBlock = openapi.slice(openapi.indexOf("\ninfo:"), openapi.indexOf("\n", openapi.indexOf("\n  version:") + 1));
    expect(infoBlock).toContain(`\n  version: ${TERMINOLOGY_CONTRACT_VERSION}`);
  });
});

describe("plain-text rule in the bundle schema (ADR-0051 S1)", () => {
  it.each(["label", "short", "definition"] as const)("rejects markup in %s", (field) => {
    const bundle = makeBundle();
    bundle.terms["fin.pnl.allTime"] = { ...bundle.terms["fin.pnl.allTime"], [field]: "<img src=x onerror=alert(1)>" };
    expect(parseTerminologyBundle(bundle)).toBeNull();
  });
});
