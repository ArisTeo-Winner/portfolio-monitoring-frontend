#!/usr/bin/env node
/**
 * Vendors the Terminology Service contract (ADR-0049, ADR-0051 C2/S2) from the
 * backend repo and regenerates everything derived from it. Nothing here is
 * written by hand:
 *
 *   contracts/terminology/terminology.v1.openapi.yaml       ← copied (source of truth)
 *   contracts/terminology/terminology-bundle.v1.schema.json ← copied (Zod is built
 *                                                              from it at runtime)
 *   contracts/terminology/terminology-concepts.v1.json      ← copied (concept registry)
 *   contracts/terminology/SHA256SUMS                        ← copied (integrity)
 *   src/features/terminology/generated/terminology.v1.ts    ← openapi-typescript
 *   src/features/terminology/generated/concept-ids.ts       ← from the registry
 *
 * Integrity (S2): the source is verified against its SHA256SUMS BEFORE copying,
 * so a misaligned or hand-edited contract never lands here. Files are copied
 * byte for byte (sums are over LF bytes; .gitattributes keeps them LF).
 * SHA256SUMS detects drift or accidental edits, not authenticity.
 *
 * Usage:
 *   npm run terminology:contract                 # backend repo next to this one
 *   npm run terminology:contract -- <dir>        # explicit contract directory
 *   TERMINOLOGY_CONTRACT_DIR=<dir> npm run terminology:contract
 *   npm run terminology:contract -- --types-only # only regenerate from the vendored copy
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const ARTIFACTS = [
  "terminology.v1.openapi.yaml",
  "terminology-bundle.v1.schema.json",
  "terminology-concepts.v1.json",
];
const SUMS_FILE = "SHA256SUMS";
const VENDOR_DIR = resolve("contracts/terminology");
const GENERATED_DIR = resolve("src/features/terminology/generated");
const TYPES_OUT = resolve(GENERATED_DIR, "terminology.v1.ts");
const CONCEPTS_OUT = resolve(GENERATED_DIR, "concept-ids.ts");
const SERVABLE = new Set(["approved", "deprecated"]);

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

/** Parses `<hex>  <file>` lines (sha256sum format) and checks every artifact. */
function verifySums(dir) {
  const sumsPath = resolve(dir, SUMS_FILE);
  if (!existsSync(sumsPath)) fail(`No existe ${sumsPath}.`);
  const expected = new Map(
    readFileSync(sumsPath, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const match = /^([0-9a-f]{64}) [ *](.+)$/.exec(line);
        if (!match) fail(`Línea inválida en ${sumsPath}: ${line}`);
        return [match[2], match[1]];
      }),
  );
  for (const file of ARTIFACTS) {
    const path = resolve(dir, file);
    if (!existsSync(path)) fail(`No existe ${path}.`);
    if (!expected.has(file)) fail(`${SUMS_FILE} no cubre ${file}.`);
    const actual = createHash("sha256").update(readFileSync(path)).digest("hex");
    if (actual !== expected.get(file)) {
      fail(`${file} no coincide con ${SUMS_FILE} en ${dir} (¿CRLF o edición manual?).`);
    }
  }
}

const args = process.argv.slice(2);
const typesOnly = args.includes("--types-only");
const sourceArg = args.find((arg) => !arg.startsWith("--"));

if (!typesOnly) {
  const sourceDir = resolve(
    sourceArg ?? process.env.TERMINOLOGY_CONTRACT_DIR ?? "../crypto-portfolio-monitoring/docs/contracts/terminology",
  );
  verifySums(sourceDir);
  mkdirSync(VENDOR_DIR, { recursive: true });
  for (const file of [...ARTIFACTS, SUMS_FILE]) copyFileSync(resolve(sourceDir, file), resolve(VENDOR_DIR, file));
  console.log(`✔ Contrato verificado y copiado desde ${sourceDir}`);
}
verifySums(VENDOR_DIR);

mkdirSync(GENERATED_DIR, { recursive: true });
execFileSync(
  process.execPath,
  [
    resolve("node_modules/openapi-typescript/bin/cli.js"),
    resolve(VENDOR_DIR, "terminology.v1.openapi.yaml"),
    "--output",
    TYPES_OUT,
  ],
  { stdio: "inherit" },
);

const openapi = readFileSync(resolve(VENDOR_DIR, "terminology.v1.openapi.yaml"), "utf8");
const contractVersion = /^info:\s*\n(?:[ \t].*\n)*?[ \t]+version:\s*["']?([^"'\s]+)/m.exec(openapi)?.[1];
if (!contractVersion) fail("No encontré info.version en el OpenAPI.");

const registry = JSON.parse(readFileSync(resolve(VENDOR_DIR, "terminology-concepts.v1.json"), "utf8"));
if (registry.artifact !== "terminology-concepts") fail("terminology-concepts.v1.json no es el registro esperado.");
const servable = registry.concepts.filter((c) => SERVABLE.has(c.status)).map((c) => c.id);
const deprecated = registry.concepts.filter((c) => c.status === "deprecated");
const retired = registry.concepts.filter((c) => c.status === "retired");
const literal = (value) => JSON.stringify(value);
const objectLiteral = (concepts) =>
  concepts.length === 0
    ? "{}"
    : `{\n${concepts.map((c) => `  ${literal(c.id)}: ${literal(c.replacedBy)},`).join("\n")}\n}`;

writeFileSync(
  CONCEPTS_OUT,
  `// Generated by scripts/sync-terminology-contract.mjs from
// contracts/terminology/terminology-concepts.v1.json — do not edit by hand.

/** info.version of the vendored OpenAPI (ADR-0051 S2). */
export const TERMINOLOGY_CONTRACT_VERSION = ${literal(contractVersion)};

/** Servable concepts (approved | deprecated). Draft concepts are never served. */
export const SERVABLE_CONCEPT_IDS = [
${servable.map((id) => `  ${literal(id)},`).join("\n")}
] as const;

export type ConceptId = (typeof SERVABLE_CONCEPT_IDS)[number];

/** Deprecated but still served: show them, plan the move to \`replacedBy\`. */
export const DEPRECATED_CONCEPTS: Readonly<Partial<Record<ConceptId, string | null>>> = ${objectLiteral(deprecated)};

/** Retired concepts (410 on /concepts/{id}) and their replacement, if any. */
export const RETIRED_CONCEPTS: Readonly<Record<string, string | null>> = ${objectLiteral(retired)};
`,
);
console.log(
  `✔ Tipos generados (contrato ${contractVersion}; ${servable.length} conceptos servibles, ${deprecated.length} deprecated, ${retired.length} retired)`,
);
