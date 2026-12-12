import { fireEvent, screen } from "@testing-library/react";
import es from "../../../../messages/es.json";
import { renderWithIntl } from "@/test/intl";
import { PortfolioOnboarding } from "../components/portfolio-onboarding";

const copy = es.portfolioWorkspaces.onboarding;

describe("PortfolioOnboarding", () => {
  it("renders the three start options with the localized title", () => {
    renderWithIntl(<PortfolioOnboarding onAddFirst={vi.fn()} onCreateEmpty={vi.fn()} onImportFirst={vi.fn()} />);
    expect(screen.getByText(copy.title)).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-onboarding-add")).toHaveTextContent(copy.addTitle);
    expect(screen.getByTestId("portfolio-onboarding-import")).toHaveTextContent(copy.importTitle);
    expect(screen.getByTestId("portfolio-onboarding-create")).toHaveTextContent(copy.createTitle);
  });

  it("routes each card to its own handler", () => {
    const onAddFirst = vi.fn();
    const onImportFirst = vi.fn();
    const onCreateEmpty = vi.fn();
    renderWithIntl(<PortfolioOnboarding onAddFirst={onAddFirst} onCreateEmpty={onCreateEmpty} onImportFirst={onImportFirst} />);

    fireEvent.click(screen.getByTestId("portfolio-onboarding-add"));
    expect(onAddFirst).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("portfolio-onboarding-import"));
    expect(onImportFirst).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("portfolio-onboarding-create"));
    expect(onCreateEmpty).toHaveBeenCalledTimes(1);
  });

  it("disables the options while a portfolio is being created", () => {
    const onAddFirst = vi.fn();
    renderWithIntl(<PortfolioOnboarding busy onAddFirst={onAddFirst} onCreateEmpty={vi.fn()} onImportFirst={vi.fn()} />);
    const add = screen.getByTestId("portfolio-onboarding-add");
    expect(add).toBeDisabled();
    fireEvent.click(add);
    expect(onAddFirst).not.toHaveBeenCalled();
  });
});
