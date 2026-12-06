import { fireEvent, screen, within } from "@testing-library/react";
import es from "../../../../messages/es.json";
import { renderWithIntl } from "@/test/intl";
import { PortfolioNav, type PortfolioNavProps } from "../components/portfolio-nav";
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
    summary: null,
    ...extra,
  };
}

const list = [
  portfolio("a", "Crypto", { isDefault: true, sortOrder: 0 }),
  portfolio("b", "Largo plazo", { sortOrder: 1, includeInOverview: false }),
  portfolio("c", "GBM", { sortOrder: 2 }),
];

function setup(overrides: Partial<PortfolioNavProps> = {}) {
  const props: PortfolioNavProps = {
    portfolios: list,
    scope: { portfolioId: "b" },
    status: "ready",
    overviewValueLabel: "$1,000.00",
    onSelect: vi.fn(),
    onRetry: vi.fn(),
    onCreate: vi.fn(),
    onMove: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  renderWithIntl(<PortfolioNav {...props} />);
  return props;
}

describe("PortfolioNav", () => {
  it("lists Overview first, then the user's portfolios in order, with the active one marked", () => {
    setup();
    expect(screen.getByTestId("portfolio-nav-overview")).toHaveTextContent(copy.nav.overview);
    const names = screen.getAllByTestId("portfolio-nav-item-name").map((n) => n.textContent);
    expect(names).toEqual(["Crypto", "Largo plazo", "GBM"]);
    const items = screen.getAllByTestId("portfolio-nav-item");
    expect(items[1]).toHaveAttribute("aria-current", "page");
    expect(items[0]).not.toHaveAttribute("aria-current");
  });

  it("announces the default and excluded states as text, not only as icons", () => {
    setup();
    const [crypto, longTerm] = screen.getAllByTestId("portfolio-nav-item");
    expect(within(crypto).getByRole("img", { name: copy.nav.defaultBadge })).toBeInTheDocument();
    expect(within(longTerm).getByRole("img", { name: copy.nav.excluded })).toBeInTheDocument();
  });

  it("selects Overview or a portfolio", () => {
    const props = setup();
    fireEvent.click(screen.getByTestId("portfolio-nav-overview"));
    expect(props.onSelect).toHaveBeenCalledWith("overview");
    fireEvent.click(screen.getAllByTestId("portfolio-nav-item")[2]);
    expect(props.onSelect).toHaveBeenCalledWith({ portfolioId: "c" });
  });

  it("shows one 44px actions menu per row only in edit mode, with disabled items that say why", () => {
    const props = setup();
    expect(screen.queryByTestId("portfolio-row-actions")).toBeNull();

    fireEvent.click(screen.getByTestId("portfolio-nav-edit"));
    expect(screen.getByTestId("portfolio-nav-edit")).toHaveAttribute("aria-pressed", "true");
    const triggers = screen.getAllByTestId("portfolio-row-actions");
    expect(triggers).toHaveLength(3);
    expect(triggers[0].className).toMatch(/h-11 w-11/);

    fireEvent.click(triggers[0]);
    const menu = screen.getByRole("menu");
    const moveUp = within(menu).getByRole("menuitem", { name: new RegExp(copy.actions.moveUp) });
    expect(moveUp).toHaveAttribute("aria-disabled", "true");
    expect(menu).toHaveTextContent(copy.reasons.first);
    fireEvent.click(moveUp);
    expect(props.onMove).not.toHaveBeenCalled();

    fireEvent.click(within(menu).getByRole("menuitem", { name: new RegExp(copy.actions.moveDown) }));
    expect(props.onMove).toHaveBeenCalledWith("a", 1);
  });

  it("does not offer deleting the only portfolio (R3)", () => {
    const props = setup({ portfolios: [list[0]], scope: { portfolioId: "a" } });
    fireEvent.click(screen.getByTestId("portfolio-nav-edit"));
    fireEvent.click(screen.getByTestId("portfolio-row-actions"));
    const remove = screen.getByRole("menuitem", { name: new RegExp(copy.actions.delete) });
    expect(remove).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("menu")).toHaveTextContent(copy.reasons.lastPortfolio);
    fireEvent.click(remove);
    expect(props.onDelete).not.toHaveBeenCalled();
  });

  it("shows search only past the threshold and filters by name", () => {
    const many = Array.from({ length: 9 }, (_, i) => portfolio(`p${i}`, `Cartera ${i}`, { sortOrder: i }));
    setup({ portfolios: many, scope: "overview" });
    fireEvent.change(screen.getByPlaceholderText(copy.nav.search), { target: { value: "cartera 7" } });
    expect(screen.getAllByTestId("portfolio-nav-item-name").map((n) => n.textContent)).toEqual(["Cartera 7"]);
  });

  it("keeps Overview usable when the list fails, with a retry", () => {
    const props = setup({ status: "error", portfolios: [] });
    expect(screen.getByRole("alert")).toHaveTextContent(copy.nav.loadError);
    fireEvent.click(screen.getByRole("button", { name: copy.nav.retry }));
    expect(props.onRetry).toHaveBeenCalled();
    expect(screen.getByTestId("portfolio-nav-overview")).toBeEnabled();
  });
});
