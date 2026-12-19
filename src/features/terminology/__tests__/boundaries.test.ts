// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * ADR-0051 D4.1 / ADR-0050 D4: terminology is the published language and
 * depends on no business feature. Every import must resolve inside this
 * feature, to src/lib, to the vendored contract, or to a package.
 */
const SRC = resolve(__dirname, "../../..");
const FEATURE = resolve(__dirname, "..");
const FEATURES = join(SRC, "features");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory())
      return name === "__tests__" ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

function resolveSpecifier(file: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) return join(SRC, specifier.slice(2));
  if (specifier.startsWith(".")) return resolve(dirname(file), specifier);
  return null; // package
}

describe("terminology feature boundaries", () => {
  it("imports no other feature", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(FEATURE)) {
      const code = readFileSync(file, "utf8");
      for (const [, specifier] of code.matchAll(
        /(?:from|import)\s*\(?\s*["']([^"']+)["']/g,
      )) {
        const target = resolveSpecifier(file, specifier);
        if (!target) continue;
        const insideFeatures = target.startsWith(FEATURES + sep);
        const insideSelf =
          target === FEATURE || target.startsWith(FEATURE + sep);
        if (insideFeatures && !insideSelf)
          offenders.push(`${relative(SRC, file)} → ${specifier}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
