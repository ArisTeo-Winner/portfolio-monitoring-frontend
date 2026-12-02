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
  ],
};

// ADR-0048: files pending incremental extraction to `messages/{locale}.json`.
// Remove entries from this list as each component/page is migrated to `next-intl`
// so hardcoded JSX text becomes a hard error there too.
const i18nLegacyFiles = [
  "src/app/[[]locale[]]/[(]protected[)]/dashboard/page.tsx",
  "src/app/[[]locale[]]/[(]protected[)]/portfolio/page.tsx",
  "src/app/[[]locale[]]/[(]protected[)]/portfolio/[[]symbol[]]/page.tsx",
  "src/app/[[]locale[]]/[(]protected[)]/transactions/page.tsx",
  "src/app/[[]locale[]]/auth/callback/page.tsx",
  "src/components/auth/auth-dialog.tsx",
  "src/components/auth/auth-experience.tsx",
  "src/components/auth/login-form.tsx",
  "src/components/auth/register-form.tsx",
  "src/components/cetes/CetesCurveWidget.tsx",
  "src/components/cetes/CetesMarkToMarketCard.tsx",
  "src/components/charts/HoldingsChart.tsx",
  "src/components/import/gbm-channel-card.tsx",
  "src/components/import/gbm-upload-section.tsx",
  "src/components/import/import-job-card.tsx",
  "src/components/import/import-review-panel.tsx",
  "src/components/layout/protected-shell.tsx",
  "src/components/market/explore-assets-section.tsx",
  "src/components/market/markets-page.tsx",
  "src/components/portfolio/asset-chart-container.tsx",
  "src/components/portfolio/asset-chart.tsx",
  "src/components/portfolio/create-portfolio-modal.tsx",
  "src/components/portfolio/dividends-panel.tsx",
  "src/components/portfolio/holding-history-chart.tsx",
  "src/components/portfolio/holding-trading-workspace.tsx",
  "src/components/portfolio/holdings-chart.tsx",
  "src/components/portfolio/my-dividends-table.tsx",
  "src/components/portfolio/portfolio-chart.tsx",
  "src/components/portfolio/portfolio-sidebar.tsx",
  "src/components/portfolio/portfolio-widgets.tsx",
  "src/components/public/landing-page.tsx",
  "src/components/settings/account-settings-form.tsx",
  "src/components/settings/confirm-dialog.tsx",
  "src/components/settings/preferences-settings-form.tsx",
  "src/components/settings/security-settings-form.tsx",
  "src/components/settings/sessions-settings.tsx",
  "src/components/settings/settings-shell.tsx",
  "src/components/transactions/add-transaction-modal.tsx",
  "src/components/transactions/cryptoSelector.tsx",
  "src/components/transactions/friction-breakdown-card.tsx",
  "src/components/transactions/split-adjustment-card.tsx",
  "src/components/transactions/transactions-table.tsx",
  "src/components/ui/date-time-picker.tsx",
  "src/components/ui/modal.tsx",
  "src/features/market/components/DividendGrowthCard.tsx",
  "src/features/portfolio-chart/components/PortfolioChart.tsx",
];

const eslintConfig = [
  {
    ignores: [
      ".next-build/**",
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
    },
  },
  {
    files: i18nLegacyFiles,
    rules: {
      "react/jsx-no-literals": ["warn", jsxNoLiteralsOptions],
    },
  },
  {
    files: ["**/__tests__/**", "**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "tests/**"],
    rules: {
      "react/jsx-no-literals": "off",
    },
  },
];

export default eslintConfig;
