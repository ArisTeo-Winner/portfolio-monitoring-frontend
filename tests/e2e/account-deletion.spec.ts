import { test, expect, type Page } from "@playwright/test";
import { loginAs, mockBackendAPIs } from "./helpers";

// ADR-0060 secure account deletion (account-deletion.v1), CoinMarketCap style:
// danger zone → exact confirmation phrase → 6-digit email OTP → scheduled notice,
// plus the public confirm/cancel email-link pages. The backend is mocked at the
// same-origin BFF boundary with page.route, so the flow is deterministic and
// needs neither a running backend nor Resend. xs-mobile project only (375×812).

const CHALLENGE = {
  status: "CHALLENGE_SENT",
  maskedEmail: "u***@test.com",
  expiresInSeconds: 900,
  resendAvailableInSeconds: 60,
  resendsRemaining: 3,
};

const PENDING = {
  status: "DELETION_PENDING",
  scheduledFor: "2027-01-01T12:00:00Z",
  gracePeriodDays: 14,
};

// One handler for every /api/me/account/deletion* BFF path, branching by method
// and sub-path. `confirm` is the step that would drop cpm.rt server-side.
async function mockDeletionBff(page: Page, opts: { initialStatus?: 200 | 204 } = {}) {
  await page.route(/\/api\/me\/account\/deletion/, (route) => {
    const req = route.request();
    const url = req.url();
    if (url.includes("/deletion/confirm")) {
      return route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify(PENDING) });
    }
    if (url.includes("/deletion/resend")) {
      return route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify(CHALLENGE) });
    }
    if (req.method() === "GET") {
      // Resume check on mount: 204 = no active challenge (fresh danger zone).
      return opts.initialStatus === 200
        ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(CHALLENGE) })
        : route.fulfill({ status: 204, body: "" });
    }
    // POST base = initiate with the phrase.
    return route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify(CHALLENGE) });
  });
}

function phraseInput(page: Page) {
  return page.getByTestId("delete-account-phrase-input").locator("input");
}
function codeInput(page: Page) {
  return page.getByTestId("delete-account-code-input").locator("input");
}

test.describe("Account deletion (xs-mobile) — ADR-0060 CMC-style flow", () => {
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "xs-mobile", "xs-mobile project only");
  });

  test("danger zone → phrase → OTP → scheduled notice", async ({ page }) => {
    await mockBackendAPIs(page);
    await mockDeletionBff(page);
    await loginAs(page);

    await page.goto("/settings/account");
    await expect(page.getByTestId("account-settings-form")).toBeVisible({ timeout: 10_000 });

    // Danger zone card is present with its destructive trigger.
    const card = page.getByTestId("settings-card-danger-zone");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    await page.getByTestId("open-delete-account").click();

    // Phrase gate: the destructive submit stays disabled until the EXACT phrase.
    const phraseSubmit = page.getByTestId("delete-account-phrase-submit");
    await expect(phraseSubmit).toBeDisabled();
    await phraseInput(page).fill("eliminar"); // partial
    await expect(phraseSubmit).toBeDisabled();
    await phraseInput(page).fill("ELIMINAR MI CUENTA"); // exact es phrase
    await expect(phraseSubmit).toBeEnabled();
    await phraseSubmit.click();

    // OTP screen appears with the masked email and expiry countdown.
    await expect(page.getByTestId("delete-account-code-dialog")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("u***@test.com")).toBeVisible();
    await expect(page.getByTestId("deletion-code-expiry")).toBeVisible();

    const codeSubmit = page.getByTestId("delete-account-code-submit");
    await expect(codeSubmit).toBeDisabled();
    await codeInput(page).fill("123456");
    await expect(codeSubmit).toBeEnabled();
    await codeSubmit.click();

    // Scheduled notice replaces the card — no session dependency.
    await expect(page.getByTestId("deletion-scheduled-notice")).toBeVisible({ timeout: 10_000 });
  });

  test("resume: an active challenge reopens the OTP screen on load", async ({ page }) => {
    await mockBackendAPIs(page);
    await mockDeletionBff(page, { initialStatus: 200 });
    await loginAs(page);

    await page.goto("/settings/account");
    await expect(page.getByTestId("delete-account-code-dialog")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("u***@test.com")).toBeVisible();
  });

  test("a wrong code shows the remaining attempts without leaving the screen", async ({ page }) => {
    await mockBackendAPIs(page);
    await mockDeletionBff(page);
    // Override confirm with a 400 ACCOUNT_DELETION_CODE_INVALID (2 attempts left).
    await page.route(/\/api\/me\/account\/deletion\/confirm/, (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ status: 400, errorCode: "ACCOUNT_DELETION_CODE_INVALID", errors: ["attemptsRemaining=2"] }),
      }),
    );
    await loginAs(page);

    await page.goto("/settings/account");
    await page.getByTestId("open-delete-account").click();
    await phraseInput(page).fill("ELIMINAR MI CUENTA");
    await page.getByTestId("delete-account-phrase-submit").click();
    await expect(page.getByTestId("delete-account-code-dialog")).toBeVisible({ timeout: 10_000 });
    await codeInput(page).fill("000000");
    await page.getByTestId("delete-account-code-submit").click();

    // Still on the OTP screen, with an attempts-left message.
    await expect(page.getByTestId("delete-account-code-dialog")).toBeVisible();
    await expect(page.getByText(/Te quedan 2/)).toBeVisible();
  });

  test("public cancel link page cancels a pending deletion", async ({ page }) => {
    await page.route(/\/api\/auth\/account-deletion\/cancel/, (route) =>
      route.fulfill({ status: 204, body: "" }),
    );

    await page.goto("/es/account/delete/cancel?token=cancel-token-123");
    const submit = page.getByTestId("cancel-deletion-submit");
    await expect(submit).toBeVisible({ timeout: 10_000 });
    await submit.click();

    await expect(page.getByTestId("cancel-deletion-success")).toBeVisible({ timeout: 10_000 });
    // The token must not linger in the URL (stripped on load).
    expect(page.url()).not.toContain("cancel-token-123");
  });

  test("public confirm link page schedules the deletion", async ({ page }) => {
    await page.route(/\/api\/auth\/account-deletion\/confirm-link/, (route) =>
      route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify(PENDING) }),
    );

    await page.goto("/es/account/delete/confirm?token=confirm-token-123");
    const submit = page.getByTestId("confirm-deletion-submit");
    await expect(submit).toBeVisible({ timeout: 10_000 });
    await submit.click();

    await expect(page.getByTestId("deletion-scheduled-notice")).toBeVisible({ timeout: 10_000 });
    expect(page.url()).not.toContain("confirm-token-123");
  });
});
