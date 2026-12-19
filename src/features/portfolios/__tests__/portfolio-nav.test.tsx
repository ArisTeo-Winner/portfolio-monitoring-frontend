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
    transactionCount: 0,
    positionCount: 0,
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

  it("has no per-row actions menu: the list only navigates and reorders", () => {
    setup();
    expect(screen.queryByRole("button", { name: /acciones/i })).toBeNull();
    expect(screen.queryByTestId("portfolio-move-up")).toBeNull();
  });

  it("reorders with 44px ↑/↓ buttons named after the portfolio, while rows stop navigating", () => {
    const props = setup();
    const toggle = screen.getByTestId("portfolio-nav-reorder");
    expect(toggle).toHaveTextContent(copy.nav.reorder);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveTextContent(copy.nav.done);

    const ups = screen.getAllByTestId("portfolio-move-up");
    const downs = screen.getAllByTestId("portfolio-move-down");
    expect(ups).toHaveLength(3);
    expect(ups[0].className).toMatch(/h-11 w-11/);
    expect(ups[0]).toBeDisabled(); // first row: nothing above
    expect(downs[2]).toBeDisabled(); // last row: nothing below
    expect(downs[0]).toHaveAccessibleName(copy.nav.moveDown.replace("{name}", "Crypto"));

    fireEvent.click(downs[0]);
    expect(props.onMove).toHaveBeenCalledWith("a", 1);
    fireEvent.click(ups[2]);
    expect(props.onMove).toHaveBeenCalledWith("c", -1);

    fireEvent.click(screen.getAllByTestId("portfolio-nav-item")[2]);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it("does not offer reordering a single portfolio", () => {
    setup({ portfolios: [list[0]], scope: { portfolioId: "a" } });
    expect(screen.queryByTestId("portfolio-nav-reorder")).toBeNull();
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
