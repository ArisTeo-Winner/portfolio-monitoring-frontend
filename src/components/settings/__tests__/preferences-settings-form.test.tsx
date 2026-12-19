import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { PreferencesSettingsForm } from "../preferences-settings-form";

const api = vi.hoisted(() => ({
  getPreferences: vi.fn(),
  updatePreferences: vi.fn(),
}));

vi.mock("@/features/settings/api/settings", () => api);

const stored = {
  autoSyncEnabled: true,
  autoSyncFrequency: "1H",
  chartDefaultTimeframe: "30D",
  dataProviderPriority: "FIRST_AVAILABLE",
  pnlMethod: "FIFO",
};

describe("PreferencesSettingsForm validation", () => {
  beforeEach(() => {
    api.getPreferences.mockReset().mockResolvedValue(stored);
    api.updatePreferences.mockReset().mockImplementation(async (values: unknown) => values);
  });

  it("shows a message and does not save when a stored value is not a known option", async () => {
    api.getPreferences.mockResolvedValue({ ...stored, pnlMethod: "LIFO" });
    const user = userEvent.setup();
    renderWithIntl(<PreferencesSettingsForm />);

    const toggle = screen.getByTestId("auto-sync-toggle");
    await waitFor(() => expect(toggle).toBeEnabled());

    await user.click(toggle);
    await user.click(screen.getByTestId("settings-save-button"));

    expect(await screen.findByText("Campo obligatorio")).toBeInTheDocument();
    expect(api.updatePreferences).not.toHaveBeenCalled();
  });

  it("saves valid preferences", async () => {
    const user = userEvent.setup();
    renderWithIntl(<PreferencesSettingsForm />);

    const toggle = screen.getByTestId("auto-sync-toggle");
    await waitFor(() => expect(toggle).toBeEnabled());

    await user.click(toggle);
    await user.click(screen.getByTestId("settings-save-button"));

    await waitFor(() => expect(api.updatePreferences).toHaveBeenCalledWith({ ...stored, autoSyncEnabled: false }));
    expect(screen.queryByText("Campo obligatorio")).not.toBeInTheDocument();
  });
});
