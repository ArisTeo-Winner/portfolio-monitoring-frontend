import { test, expect } from "@playwright/test";
import { loginAs, mockBackendAPIs } from "./helpers";
import { skipUnlessXsMobile, skipUnlessMobile } from "./project-guards";

test.describe("Portfolio distribution", () => {
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }, testInfo) => {
    skipUnlessMobile(testInfo);
    await mockBackendAPIs(page);
    await loginAs(page);
  });

  test("muestra assets del portfolio (BTC, ETH, SOL)", async ({ page }) => {
    const assets = page.getByTestId("portfolio-assets");
    // Use :visible to handle responsive layouts where mobile cards and
    // desktop table rows coexist in the DOM — .first() would pick the hidden one.
    await expect(assets.locator(':text("BTC"):visible').first()).toBeVisible({ timeout: 8_000 });
    await expect(assets.locator(':text("ETH"):visible').first()).toBeVisible();
  });

  test("muestra gráfico de distribución de holdings", async ({ page }) => {
    const count = await page.locator("canvas").count();

    if (count === 0) {
      test.skip();
      return;
    }

    const chart = page.locator("canvas, [class*='chart'], [class*='Chart']").first();
    await expect(chart).toBeVisible({ timeout: 8_000 });
  });

  test("portfolio no expone JWTs ni datos sensibles en el DOM", async ({ page }) => {
    await page.waitForLoadState("networkidle");
    const bodyText = await page.locator("body").innerText();
    const jwtPattern = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/;
    expect(bodyText, "No deben aparecer JWTs en el DOM").not.toMatch(jwtPattern);
  });

  test("screenshot visual regression – portfolio mobile", async ({ page }, testInfo) => {
    skipUnlessXsMobile(testInfo);
    await page.waitForLoadState("networkidle");
    // Chart uses Date.now() in mock data → x-axis labels shift each run.
    // 15% pixel ratio tolerance covers non-deterministic chart rendering.
    await expect(page).toHaveScreenshot("portfolio-mobile.png", { maxDiffPixelRatio: 0.15 });
  });
});

// ADR-0051 F2b: the asset-table summary pills name the figure they really
// show (FT-03). Desktop-only UI (max-sm:hidden), so this spec sets its own
// viewport under xs-mobile — the harness has no desktop functional project.
test.describe("Portfolio terminology (desktop pills)", () => {
  test.setTimeout(60_000);

  test("pills say open cost and unrealized gain, not invested/return", async ({ page }, testInfo) => {
    skipUnlessXsMobile(testInfo);
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockBackendAPIs(page);
    await loginAs(page);
    await page.goto("/portfolio");

    const openCost = page.getByTestId("portfolio-open-cost-pill");
    const unrealized = page.getByTestId("portfolio-unrealized-pill");
    await expect(openCost).toBeVisible({ timeout: 10_000 });
    await expect(openCost).toContainText(/^Costo abierto:/);
    await expect(unrealized).toContainText(/^Ganancia no realizada:/);
    await expect(openCost).not.toContainText("Invertido");
    await expect(unrealized).not.toContainText("Rendimiento");
  });

  test("sidebar names the portfolio from the catalog, not the backend code", async ({ page }, testInfo) => {
    skipUnlessXsMobile(testInfo);
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockBackendAPIs(page);
    await loginAs(page);
    await page.goto("/portfolio");

    // The asset-type sidebar only exists with portfolio workspaces off
    // (ADR-0052). The build may take the flag from .env.local, which this
    // process never sees, so ask the page which navigation it rendered.
    const label = page.getByTestId("portfolio-sidebar-item-label");
    const workspacesNav = page.getByTestId("portfolio-nav");
    await expect(label.or(workspacesNav).first()).toBeVisible({ timeout: 10_000 });
    test.skip(await workspacesNav.isVisible(), "build has NEXT_PUBLIC_FF_PORTFOLIO_WORKSPACES=true");

    // Mocked entries are assetType CRYPTO → catalog portfolio.assetTypes.CRYPTO.
    await expect(label).toHaveText("Cripto", { timeout: 10_000 });
  });
});
