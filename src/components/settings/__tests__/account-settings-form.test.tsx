import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { AccountSettingsForm } from "../account-settings-form";

const api = vi.hoisted(() => ({
  getAccountSettings: vi.fn(),
  updateAccountSettings: vi.fn(),
}));

vi.mock("@/features/settings/api/settings", () => api);

describe("AccountSettingsForm validation", () => {
  beforeEach(() => {
    api.getAccountSettings.mockReset().mockResolvedValue({
      firstName: "Ana",
      lastName: "López",
      preferredCurrency: "USD",
      timezone: "UTC",
    });
    api.updateAccountSettings.mockReset().mockResolvedValue({});
  });

  it("shows the max-length message and does not save when a field is too long", async () => {
    const user = userEvent.setup();
    renderWithIntl(<AccountSettingsForm />);

    const firstName = within(screen.getByTestId("first-name-input")).getByRole("textbox");
    await waitFor(() => expect(firstName).toBeEnabled());

    await user.clear(firstName);
    await user.type(firstName, "a".repeat(61));
    await user.click(screen.getByTestId("settings-save-button"));

    expect(await screen.findByText("Máximo 60 caracteres")).toBeInTheDocument();
    expect(api.updateAccountSettings).not.toHaveBeenCalled();
  });

  it("saves when the values are valid", async () => {
    const user = userEvent.setup();
    renderWithIntl(<AccountSettingsForm />);

    const firstName = within(screen.getByTestId("first-name-input")).getByRole("textbox");
    await waitFor(() => expect(firstName).toBeEnabled());

    await user.type(firstName, "x");
    await user.click(screen.getByTestId("settings-save-button"));

    await waitFor(() => expect(api.updateAccountSettings).toHaveBeenCalledTimes(1));
    expect(api.updateAccountSettings.mock.calls[0][0]).toMatchObject({ firstName: "Anax", timezone: "UTC" });
  });
});
