import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { ConfirmPhraseDialog } from "../confirm-phrase-dialog";

vi.mock("@/features/account-deletion/api/request-deletion", () => ({
  requestAccountDeletion: vi.fn(),
}));

import { requestAccountDeletion } from "@/features/account-deletion/api/request-deletion";

const mockedRequest = vi.mocked(requestAccountDeletion);

function input() {
  return screen.getByTestId("delete-account-phrase-input").querySelector("input") as HTMLInputElement;
}
function submit() {
  return screen.getByTestId("delete-account-phrase-submit") as HTMLButtonElement;
}

describe("ConfirmPhraseDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps the destructive action disabled until the exact phrase is typed", async () => {
    const user = userEvent.setup();
    renderWithIntl(<ConfirmPhraseDialog onChallenge={vi.fn()} onClose={vi.fn()} />);

    expect(submit()).toBeDisabled();

    await user.type(input(), "eliminar mi cuenta"); // wrong case
    expect(submit()).toBeDisabled();

    await user.clear(input());
    await user.type(input(), "ELIMINAR MI CUENTA"); // exact es phrase
    expect(submit()).toBeEnabled();
  });

  it("starts the challenge and hands it up on submit", async () => {
    const user = userEvent.setup();
    const challenge = {
      maskedEmail: "a***@example.com",
      expiresInSeconds: 600,
      resendAvailableInSeconds: 30,
      resendsRemaining: 3,
    };
    mockedRequest.mockResolvedValue(challenge);
    const onChallenge = vi.fn();

    renderWithIntl(<ConfirmPhraseDialog onChallenge={onChallenge} onClose={vi.fn()} />);
    await user.type(input(), "ELIMINAR MI CUENTA");
    await user.click(submit());

    await waitFor(() => expect(onChallenge).toHaveBeenCalledWith(challenge));
    expect(mockedRequest).toHaveBeenCalledWith("ELIMINAR MI CUENTA", "es");
  });
});
