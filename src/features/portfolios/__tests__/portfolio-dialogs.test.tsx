import { fireEvent, screen, waitFor } from "@testing-library/react";
import es from "../../../../messages/es.json";
import { ApiError } from "@/lib/api/problem-details";
import { renderWithIntl } from "@/test/intl";
import { CreatePortfolioDialog, DeletePortfolioDialog } from "../components/portfolio-dialogs";
import { PORTFOLIO_ERROR_CODES, type Portfolio } from "../model/portfolio.types";

const copy = es.portfolioWorkspaces;

const existing: Portfolio = {
  id: "a",
  name: "Crypto",
  icon: { type: "GENERATED" },
  colorToken: 1,
  isDefault: true,
  includeInOverview: true,
  sortOrder: 0,
  createdAt: "2026-12-01T00:00:00Z",
  transactionCount: 0,
  positionCount: 0,
  summary: null,
};

function openForm(onCreate = vi.fn().mockResolvedValue({})) {
  renderWithIntl(<CreatePortfolioDialog onClose={vi.fn()} onCreate={onCreate} portfolios={[existing]} />);
  fireEvent.click(screen.getByRole("button", { name: new RegExp(copy.create.methodManual) }));
  return { onCreate, input: screen.getByTestId("portfolio-name-input") as HTMLInputElement };
}

describe("CreatePortfolioDialog", () => {
  it("is a labelled modal dialog that starts on the method step, with the unavailable methods marked", () => {
    renderWithIntl(<CreatePortfolioDialog onClose={vi.fn()} onCreate={vi.fn()} portfolios={[existing]} />);
    const dialog = screen.getByRole("dialog", { name: copy.create.title });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: new RegExp(copy.create.methodCsv) })).toHaveAttribute("aria-disabled", "true");
  });

  it("suggests a free name and submits it with an idempotency key", async () => {
    const { onCreate, input } = openForm();
    expect(input.value).toBe(`${copy.create.suggestedBase} 2`); // one portfolio already exists
    fireEvent.change(input, { target: { value: "Dividendos" } });
    fireEvent.click(screen.getByTestId("portfolio-form-submit"));
    await waitFor(() => expect(onCreate).toHaveBeenCalled());
    const [values, key] = onCreate.mock.calls[0];
    expect(values).toMatchObject({ name: "Dividendos", icon: { type: "GENERATED" } });
    expect(key).toEqual(expect.any(String));
  });

  it("validates the name on the client and blocks submit", async () => {
    const { onCreate, input } = openForm();
    fireEvent.change(input, { target: { value: "crypto" } });
    expect(await screen.findByText(copy.form.errors.taken)).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("portfolio-form-submit")).toBeDisabled();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("maps a server 409 name clash onto the field, and retries with a new key", async () => {
    const onCreate = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(409, "conflict", { status: 409, errorCode: PORTFOLIO_ERROR_CODES.nameTaken }))
      .mockResolvedValueOnce({});
    const { input } = openForm(onCreate);
    fireEvent.change(input, { target: { value: "Trading" } });
    fireEvent.click(screen.getByTestId("portfolio-form-submit"));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(copy.form.errors.taken)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Trading 2" } });
    await waitFor(() => expect(screen.getByTestId("portfolio-form-submit")).toBeEnabled());
    fireEvent.click(screen.getByTestId("portfolio-form-submit"));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(2));
    expect(onCreate.mock.calls[1][1]).not.toBe(onCreate.mock.calls[0][1]);
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    renderWithIntl(<CreatePortfolioDialog onClose={onClose} onCreate={vi.fn()} portfolios={[]} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});

describe("DeletePortfolioDialog", () => {
  it("only confirms once the exact name is typed, and warns when it is the default", () => {
    const onConfirm = vi.fn();
    renderWithIntl(<DeletePortfolioDialog onClose={vi.fn()} onConfirm={onConfirm} portfolio={existing} />);
    expect(screen.getByRole("dialog")).toHaveTextContent(copy.delete.wasDefault);
    const submit = screen.getByTestId("delete-confirm-submit");
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId("delete-confirm-input"), { target: { value: "Crypt" } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId("delete-confirm-input"), { target: { value: "Crypto" } });
    fireEvent.click(submit);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
