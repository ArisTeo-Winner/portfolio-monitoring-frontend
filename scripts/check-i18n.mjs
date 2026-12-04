#!/usr/bin/env node
/**
 * i18n catalog gate (ADR-0048) — run in CI and after `npm run i18n:pull`.
 *
 * messages/es.json is the source of truth (base language in Tolgee);
 * messages/en.json must mirror it. Fails (exit 1) when:
 *   - a key exists in one catalog but not the other;
 *   - a message is empty;
 *   - the ICU arguments differ between languages ({count}, {price}, …),
 *     which would crash or render a raw placeholder at runtime.
 *
 * Dependency-free on purpose so it runs right after `npm ci`, before build.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const BASE = "es";
const LOCALES = ["es", "en"];

function load(locale) {
  const file = resolve("messages", `${locale}.json`);
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`✖ messages/${locale}.json no es JSON válido: ${error.message}`);
    process.exit(1);
  }
}

function flatten(node, prefix = "", out = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object") flatten(value, path, out);
    else out.set(path, value);
  }
  return out;
}

// ICU argument names, e.g. `{name}` or `{count, plural, one {…} other {…}}`.
// A minimal parser, not a regex: the bodies of plural/select branches are
// messages themselves (`{direction, select, up {sube} …}` — `sube` is text,
// not an argument), so only the argument slot of each `{…}` is collected and
// branch bodies are parsed recursively.
function icuArgs(message) {
  const text = String(message);
  const args = new Set();
  let i = 0;

  const skipSpace = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };

  // Parses a message until an unmatched `}` (end of a branch) or end of text.
  function parseMessage() {
    while (i < text.length) {
      const ch = text[i];
      if (ch === "'" && text[i + 1] === "'") {
        i += 2; // '' is a literal apostrophe
      } else if (ch === "'" && (text[i + 1] === "{" || text[i + 1] === "}")) {
        // ICU quoting starts only before a syntax char ('{…}' is literal text);
        // a plain apostrophe ("couldn't", "Today's") is ordinary text.
        const end = text.indexOf("'", i + 1);
        i = end === -1 ? text.length : end + 1;
      } else if (ch === "{") {
        i++;
        parseArgument();
      } else if (ch === "}") {
        return;
      } else {
        i++;
      }
    }
  }

  function parseArgument() {
    skipSpace();
    const nameMatch = /^[A-Za-z_][\w]*/.exec(text.slice(i));
    if (!nameMatch) {
      // Not an argument; skip to the matching brace.
      let depth = 1;
      while (i < text.length && depth > 0) {
        if (text[i] === "{") depth++;
        else if (text[i] === "}") depth--;
        i++;
      }
      return;
    }
    args.add(nameMatch[0]);
    i += nameMatch[0].length;
    skipSpace();
    if (text[i] === "}") {
      i++;
      return;
    }
    // `, type` and optional `, style-or-branches`
    i++; // ','
    skipSpace();
    const type = (/^[A-Za-z]+/.exec(text.slice(i)) ?? [""])[0];
    i += type.length;
    skipSpace();
    if (text[i] === ",") i++;
    if (["plural", "select", "selectordinal"].includes(type)) {
      // Branches: selector {message} selector {message} … }
      while (i < text.length) {
        skipSpace();
        if (text[i] === "}") {
          i++;
          return;
        }
        if (text[i] === "{") {
          i++;
          parseMessage();
          i++; // closing '}' of the branch
        } else {
          i++; // selector chars (one, other, =0, offset:1, …)
        }
      }
    } else {
      // number/date/time style: skip to the closing brace.
      while (i < text.length && text[i] !== "}") i++;
      i++;
    }
  }

  parseMessage();
  return [...args].sort().join(",");
}

const catalogs = Object.fromEntries(LOCALES.map((locale) => [locale, flatten(load(locale))]));
const base = catalogs[BASE];
const errors = [];

for (const locale of LOCALES) {
  const catalog = catalogs[locale];
  for (const [key, value] of catalog) {
    if (typeof value !== "string" || value.trim() === "") {
      errors.push(`[${locale}] ${key}: mensaje vacío o no textual`);
    }
  }
  if (locale === BASE) continue;

  for (const key of base.keys()) {
    if (!catalog.has(key)) errors.push(`[${locale}] falta la clave ${key}`);
  }
  for (const key of catalog.keys()) {
    if (!base.has(key)) errors.push(`[${locale}] clave sobrante ${key} (no existe en ${BASE})`);
  }
  for (const [key, value] of base) {
    if (!catalog.has(key)) continue;
    const expected = icuArgs(value);
    const actual = icuArgs(catalog.get(key));
    if (expected !== actual) {
      errors.push(`[${locale}] ${key}: argumentos ICU {${actual}} ≠ ${BASE} {${expected}}`);
    }
  }
}

if (errors.length > 0) {
  console.error(`✖ i18n: ${errors.length} problema(s) en los catálogos\n`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`✔ i18n: ${base.size} claves en paridad (${LOCALES.join(", ")})`);
