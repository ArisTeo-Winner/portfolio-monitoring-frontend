import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

const jsxNoLiteralsOptions = {
  noStrings: true,
  ignoreProps: true,
  allowedStrings: [
    ".",
    ",",
    ":",
    ";",
    "-",
    "—",
    "/",
    "|",
    "+",
    "%",
    "@",
    "$",
    "(",
    ")",
    "[",
    "]",
    "·",
    "•",
    "*",
    "?",
    "!",
    "--",
    "×",
    "→",
    // Decorative glyph entities (chevrons / close), not translatable copy.
    "&rsaquo;",
    "&lsaquo;",
    "&times;",
  ],
};

const eslintConfig = [
  {
    ignores: [
      ".next-build/**",
      ".next-e2e/**",
      ".claude/**",
      "playwright-report*/**",
      "blob-report/**",
      "test-results/**",
      "coverage/**",
      "dist/**",
      "debug-captures/**",
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypeScript,
  {
    rules: {
      // react-hooks v5 rules not yet stable in this plugin version
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/immutability": "off",
      "react-hooks/incompatible-library": "off",

      // Respect the _prefix convention for intentionally unused identifiers
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],

      // Prevent accidental console output leaking sensitive data in production.
      // groupCollapsed/groupEnd/table are allowed because they are only used
      // inside process.env.NODE_ENV !== "development" guards for perf traces.
      "no-console": ["warn", { allow: ["warn", "error", "groupCollapsed", "groupEnd", "table"] }],

      // ADR-0048: block hardcoded UI strings in JSX so new/migrated components use next-intl.
      "react/jsx-no-literals": ["error", jsxNoLiteralsOptions],

      // ADR-0051 S1: terminology (and any API text) is plain text. No HTML
      // injection sink anywhere, so stored XSS cannot reach the DOM.
      "react/no-danger": "error",
    },
  },
  {
    // ADR-0051 D4.1: other code uses the terminology feature only through its
    // public API (@/features/terminology) or, in server components, through
    // server/get-terminology. contract (bundles the JSON Schema), generated/,
    // snapshot/ and the BFF client stay internal.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/features/terminology/**", "src/app/api/terminology/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(@/features/|(\\.\\./)+)terminology/(?!server/get-terminology$)",
              message:
                "Import from '@/features/terminology' (or server/get-terminology in server components). Internals are private (ADR-0051 D4).",
            },
          ],
        },
      ],
    },
  },
  {
    // ADR-0060 D1/D10: the account-deletion feature is self-contained. It may
    // use shared primitives (@/lib, @/components, @/core, @/i18n) and the auth
    // feature (session + teardown), but must never couple to another feature.
    files: ["src/features/account-deletion/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(@/features/|(\\.\\./)+features/)(?!auth|account-deletion)",
              message:
                "account-deletion must not import another feature; use shared primitives or @/features/auth (ADR-0060 D1).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/__tests__/**", "**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "tests/**"],
    rules: {
      "react/jsx-no-literals": "off",
    },
  },
  {
    // Node CLI scripts report to stdout by design; they never ship to the browser.
    files: ["scripts/**"],
    rules: {
      "no-console": "off",
    },
  },
];

export default eslintConfig;
