import { fireEvent, screen, within } from "@testing-library/react";
import es from "../../../../messages/es.json";
import { renderWithIntl } from "@/test/intl";
import { PortfolioScopeHeader } from "../components/portfolio-workspaces";
import type { Portfolio } from "../model/portfolio.types";

const copy = es.portfolioWorkspaces;

function portfolio(id: string, name: string, extra: Partial<Portfolio> = {}): Portfolio {
  return {
    id,
    name,
    icon: { type: "GENERATED" },
    colorToken: 1,
    isDefault: false,
    includeInOverview: true,
    sortOrder: 0,
    createdAt: "2026-12-01T00:00:00Z",
    transactionCount: 0,
    positionCount: 0,
    summary: null,
    ...extra,
  };
}

const main = portfolio("a", "Mi portafolio", { isDefault: true });
const crypto = portfolio("b", "Crypto", { sortOrder: 1 });

function openMenu(active: Portfolio | null, portfolios = [main, crypto]) {
  const handlers = { onOpenSwitcher: vi.fn(), onEdit: vi.fn(), onSetDefault: vi.fn(), onToggleOverview: vi.fn(), onDelete: vi.fn() };
  renderWithIntl(<PortfolioScopeHeader active={active} overviewValueLabel="$1.00" portfolios={portfolios} {...handlers} />);
  if (active) fireEvent.click(screen.getByTestId("portfolio-scope-actions"));
  return handlers;
}

describe("PortfolioScopeHeader ⋯ menu", () => {
  it("is the one actions menu: actions first, then the states as switches", () => {
    const handlers = openMenu(crypto);
    const menu = screen.getByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual([copy.actions.edit, copy.actions.delete]);
    const overview = within(menu).getByRole("menuitemcheckbox", { name: copy.actions.includeInOverview });
    const isDefault = within(menu).getByRole("menuitemcheckbox", { name: copy.actions.isDefault });
    expect(overview).toHaveAttribute("aria-checked", "true");
    expect(isDefault).toHaveAttribute("aria-checked", "false");

    fireEvent.click(overview);
    expect(handlers.onToggleOverview).toHaveBeenCalledWith(crypto);
    fireEvent.click(isDefault);
    expect(handlers.onSetDefault).toHaveBeenCalledWith(crypto);
    expect(screen.getByRole("menu")).toBeInTheDocument(); // switches keep the menu open
  });

  it("locks the default switch on, with no explanatory text", () => {
    const handlers = openMenu(main);
    const isDefault = screen.getByRole("menuitemcheckbox", { name: copy.actions.isDefault });
    expect(isDefault).toHaveAttribute("aria-checked", "true");
    expect(isDefault).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(isDefault);
    expect(handlers.onSetDefault).not.toHaveBeenCalled();
  });

  it("leaves Delete out when it is the only portfolio (R3)", () => {
    openMenu(main, [main]);
    expect(screen.queryByRole("menuitem", { name: copy.actions.delete })).toBeNull();
  });

  it("closes and hands over for Edit and Delete", () => {
    const handlers = openMenu(crypto);
    fireEvent.click(screen.getByRole("menuitem", { name: copy.actions.delete }));
    expect(handlers.onDelete).toHaveBeenCalledWith(crypto);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("has no actions menu in Overview", () => {
    openMenu(null);
    expect(screen.queryByTestId("portfolio-scope-actions")).toBeNull();
  });
});
