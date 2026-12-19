import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { SecuritySettingsForm } from "../security-settings-form";

const api = vi.hoisted(() => ({
  changePassword: vi.fn(),
  getAccountSettings: vi.fn(),
}));

vi.mock("@/features/settings/api/settings", () => api);

// The test id is on the wrapper; the password field is the input inside it.
function passwordInput(testId: string) {
  return within(screen.getByTestId(testId)).getByLabelText(/contraseña/i, { selector: "input" });
}

describe("SecuritySettingsForm validation", () => {
  beforeEach(() => {
    api.getAccountSettings.mockReset().mockResolvedValue({});
    api.changePassword.mockReset().mockResolvedValue(undefined);
  });

  it("shows the required messages when submitted empty", async () => {
    const user = userEvent.setup();
    renderWithIntl(<SecuritySettingsForm />);

    await user.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect(await screen.findByText("Ingresa tu contraseña actual.")).toBeInTheDocument();
    expect(screen.getByText("Confirma la contraseña.")).toBeInTheDocument();
    expect(screen.getByText("Mínimo 8 caracteres")).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it("shows the strength message for a weak new password", async () => {
    const user = userEvent.setup();
    renderWithIntl(<SecuritySettingsForm />);

    await user.type(passwordInput("current-password-input"), "OldPass1!");
    await user.type(passwordInput("new-password-input"), "alllowercase");
    await user.type(passwordInput("confirm-password-input"), "alllowercase");
    await user.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect(await screen.findByText("Requiere una mayúscula")).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it("shows the mismatch message when the confirmation differs", async () => {
    const user = userEvent.setup();
    renderWithIntl(<SecuritySettingsForm />);

    await user.type(passwordInput("current-password-input"), "OldPass1!");
    await user.type(passwordInput("new-password-input"), "NewPass1!");
    await user.type(passwordInput("confirm-password-input"), "NewPass2!");
    await user.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });
});
