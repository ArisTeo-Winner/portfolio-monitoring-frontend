import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { expectSessionCleared, loginAs, mockBackendAPIs } from "./helpers";
import { skipUnlessXsMobile } from "./project-guards";

/**
 * ADR-0052 F2: portfolio workspaces behind NEXT_PUBLIC_FF_PORTFOLIO_WORKSPACES.
 * The flag is baked in at build time and off in the shared E2E server, so this
 * spec runs only against a build that has it on, e.g.:
 *   NEXT_PUBLIC_FF_PORTFOLIO_WORKSPACES=true PLAYWRIGHT_BASE_URL=http://localhost:3000 \
 *     npx playwright test tests/e2e/portfolio-workspaces.spec.ts --project=xs-mobile
 * /api/v1/me/portfolios is served by a stateful page.route mock (the real HTTP
 * adapter runs; the in-browser mock flag stays off).
 */

test.skip(process.env.NEXT_PUBLIC_FF_PORTFOLIO_WORKSPACES !== "true", "needs a build with NEXT_PUBLIC_FF_PORTFOLIO_WORKSPACES=true");

type Row = { id: string; name: string; isDefault: boolean; sortOrder: number; deleted?: boolean };

async function mockPortfoliosBackend(page: Page) {
  let rows: Row[] = [
    { id: "pf-main", name: "Mi portafolio", isDefault: true, sortOrder: 0 },
    { id: "pf-crypto", name: "Crypto", isDefault: false, sortOrder: 1 },
  ];
  let seq = 0;
  const live = () => rows.filter((r) => !r.deleted).sort((a, b) => a.sortOrder - b.sortOrder);
  const dto = (r: Row) => ({
    id: r.id,
    name: r.name,
    icon: { type: "GENERATED" },
    colorToken: (r.sortOrder % 12) + 1,
    isDefault: r.isDefault,
    includeInOverview: true,
    sortOrder: r.sortOrder,
    createdAt: "2026-12-01T00:00:00Z",
    transactionCount: 0,
    positionCount: 0,
    summary: null,
  });
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

  // Registered after mockBackendAPIs, whose /me/portfolio pattern also matches here: the later route wins.
  await page.route(/\/api\/v1\/me\/portfolios(\/.*)?(\?.*)?$/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/me\/portfolios/, "");
    const method = request.method();
    if (method === "GET" && path === "") {
      const items = live().map(dto);
      return json(route, {
        items,
        total: items.length,
        max: 50,
        overview: { marketValue: 0, currency: "USD", includedCount: items.length, totalCount: items.length },
        presentation: { baseCurrency: "USD", displayCurrency: "USD", fxRate: 1, rateProvider: null, rateAsOf: null },
      });
    }
    if (method === "POST" && path === "") {
      expect(request.headers()["idempotency-key"], "create carries an Idempotency-Key").toBeTruthy();
      const { name } = request.postDataJSON() as { name: string };
      const row: Row = { id: `pf-new-${++seq}`, name, isDefault: false, sortOrder: live().length };
      rows.push(row);
      return json(route, dto(row), 201);
    }
    const restore = path.match(/^\/([^/]+)\/restore$/);
    if (method === "POST" && restore) {
      const row = rows.find((r) => r.id === restore[1])!;
      row.deleted = false;
      return json(route, dto(row));
    }
    const byId = path.match(/^\/([^/]+)$/);
    if (method === "DELETE" && byId) {
      rows = rows.map((r) => (r.id === byId[1] ? { ...r, deleted: true } : r));
      return json(route, { id: byId[1], deletedAt: new Date().toISOString() }); // contract: 200, not 204
    }
    return json(route, { status: 404, errorCode: "PORTFOLIO_NOT_FOUND" }, 404);
  });
}

/**
 * The shared helper answers every /me/portfolio* URL with the positions list;
 * the holding detail reads one entry and the asset's series instead.
 */
async function mockHoldingDetail(page: Page) {
  await page.route(/\/api\/v1\/me\/portfolio\/assets\/[^/]+\/(history|markers)(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await page.route(/\/api\/v1\/me\/portfolio\/BTC(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        portfolioEntryId: "pe-btc", assetSymbol: "BTC", assetType: "CRYPTO", totalQuantity: 0.5, currentValue: 30000,
        totalInvested: 25000, totalProfitLoss: 5000, averagePricePerUnit: 50000, lastTransactionPrice: 60000,
        lastUpdated: "2025-01-15T10:00:00Z", createdAt: "2025-01-01T00:00:00Z", updatedAt: "2025-01-15T10:00:00Z",
      }),
    }),
  );
}

async function openPortfolio(page: Page, query = "") {
  await mockBackendAPIs(page);
  await mockPortfoliosBackend(page);
  await loginAs(page);
  if (query) await page.goto(`/portfolio${query}`);
  await expect(page.getByTestId("portfolio-switcher-button")).toBeVisible({ timeout: 15_000 });
}

/** Scoped to a container: below md the desktop sidebar is in the DOM but hidden. */
async function expectTouchTarget(scope: Locator | Page, testId: string) {
  const targets = await scope.getByTestId(testId).all();
  expect(targets.length, `${testId} exists`).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box, `${testId} is rendered`).not.toBeNull();
    expect(box!.height, `${testId} height ≥ 44px`).toBeGreaterThanOrEqual(44);
  }
}

test.describe("Portfolio workspaces (ADR-0052 F2) — xs-mobile", () => {
  // Login + navigation + several dialogs: against `next dev` the default 30 s is tight.
  test.describe.configure({ timeout: 90_000 });
  test.beforeEach(({ page: _page }, testInfo) => skipUnlessXsMobile(testInfo));

  test("switcher shows the default portfolio and opens the list with 44px targets", async ({ page }) => {
    await openPortfolio(page);
    const switcher = page.getByTestId("portfolio-switcher-button");
    await expect(switcher).toContainText("Mi portafolio");
    await expectTouchTarget(page, "portfolio-switcher-button");

    await switcher.click();
    const dialog = page.getByTestId("portfolio-switcher");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("portfolio-nav-item-name")).toHaveText(["Mi portafolio", "Crypto"]);
    await expectTouchTarget(dialog, "portfolio-nav-item");
    await expectTouchTarget(dialog, "portfolio-nav-create");

    // F3: switching portfolio re-reads the positions scoped to it.
    const scoped = page.waitForRequest((r) => /\/api\/v1\/me\/portfolio(\?|$)/.test(r.url()) && new URL(r.url()).searchParams.get("portfolioId") === "pf-crypto");
    await dialog.getByTestId("portfolio-nav-item").nth(1).click();
    await expect(page).toHaveURL(/[?&]portfolio=pf-crypto/, { timeout: 20_000 });
    await expect(page.getByTestId("portfolio-switcher-button")).toContainText("Crypto");
    await scoped;
  });

  test("the portfolio's queries carry its portfolioId (F3)", async ({ page }) => {
    // Each endpoint may also be read unscoped (the shell's Overview total), so
    // collect every portfolioId seen rather than the last one.
    const seen = new Map<string, Set<string | null>>();
    page.on("request", (r) => {
      const url = new URL(r.url());
      for (const [name, re] of [
        ["positions", /\/api\/v1\/me\/portfolio$/],
        ["summary", /\/api\/v1\/me\/portfolio\/summary$/],
        ["history", /\/api\/v1\/me\/portfolio\/history$/],
      ] as const) {
        if (re.test(url.pathname)) seen.set(name, (seen.get(name) ?? new Set()).add(url.searchParams.get("portfolioId")));
      }
    });
    await openPortfolio(page, "?portfolio=pf-crypto");
    await expect.poll(() => seen.get("positions")?.has("pf-crypto") ?? false, { timeout: 15_000 }).toBe(true);
    await expect.poll(() => seen.get("summary")?.has("pf-crypto") ?? false, { timeout: 15_000 }).toBe(true);
    await expect.poll(() => seen.get("history")?.has("pf-crypto") ?? false, { timeout: 15_000 }).toBe(true);
  });

  test("creates a portfolio without reloading and makes it active", async ({ page }) => {
    await openPortfolio(page);
    await page.getByTestId("portfolio-switcher-button").click();
    await page.getByTestId("portfolio-switcher").getByTestId("portfolio-nav-create").click();
    await page.getByTestId("create-portfolio-method").getByRole("button", { name: /manualmente/i }).click();

    const input = page.getByTestId("portfolio-name-input");
    await input.fill("Dividendos");
    await page.getByTestId("portfolio-form-submit").click();

    await expect(page.getByTestId("portfolio-toasts")).toContainText("Dividendos");
    await expect(page.getByTestId("portfolio-switcher-button")).toContainText("Dividendos");
    await expect(page).toHaveURL(/[?&]portfolio=pf-new-1/);
    await expectSessionCleared(page);
  });

  test("reorders from the switcher with 44px arrows", async ({ page }) => {
    await openPortfolio(page);
    await page.getByTestId("portfolio-switcher-button").click();
    const dialog = page.getByTestId("portfolio-switcher");
    await dialog.getByTestId("portfolio-nav-reorder").click();
    await expectTouchTarget(dialog, "portfolio-move-down");
    await expect(dialog.getByTestId("portfolio-move-up").first()).toBeDisabled();
    await expect(dialog.getByTestId("portfolio-move-down").last()).toBeDisabled();
  });

  test("deletes the active portfolio from the ⋯ menu on mobile and undoes it from the toast", async ({ page }) => {
    await openPortfolio(page, "?portfolio=pf-crypto");
    await expectTouchTarget(page, "portfolio-scope-actions");
    await page.getByTestId("portfolio-scope-actions").click();
    await expect(page.getByRole("menuitemcheckbox", { name: /vista general/i })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("menuitem", { name: /eliminar/i }).click();

    await page.getByTestId("delete-confirm-input").fill("Crypto");
    await page.getByTestId("delete-confirm-submit").click();

    // R4: the active context moved to the default before the row disappeared.
    await expect(page.getByTestId("portfolio-switcher-button")).toContainText("Mi portafolio");
    const toasts = page.getByTestId("portfolio-toasts");
    await expect(toasts).toContainText("Crypto");
    await toasts.getByRole("button", { name: /deshacer/i }).click();

    await expect(page.getByTestId("portfolio-switcher-button")).toContainText("Crypto");
    await expect(page).toHaveURL(/[?&]portfolio=pf-crypto/);
  });

  test("a holding's detail keeps the active portfolio, and Back returns to its list", async ({ page }) => {
    await openPortfolio(page, "?portfolio=pf-crypto");
    await mockHoldingDetail(page);
    await page.goto("/portfolio/BTC?portfolio=pf-crypto");
    await expect(page.getByTestId("portfolio-switcher-button")).toContainText("Crypto", { timeout: 15_000 });
    await page.getByRole("button", { name: /volver|back/i }).first().click();
    await expect(page).toHaveURL(/\/portfolio\?portfolio=pf-crypto$/, { timeout: 20_000 });
    await expect(page).not.toHaveURL(/type=/);
  });

  test("a link to a portfolio the user does not have lands on Overview with a notice", async ({ page }) => {
    await openPortfolio(page, "?portfolio=pf-someone-else");
    await expect(page).toHaveURL(/[?&]portfolio=overview/);
    await expect(page.getByTestId("portfolio-switcher-button")).toContainText("Vista general");
    await expect(page.getByTestId("portfolio-toasts")).not.toBeEmpty();
  });
});
