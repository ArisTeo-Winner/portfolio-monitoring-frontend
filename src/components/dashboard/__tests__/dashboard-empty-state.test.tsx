import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithIntl } from "@/test/intl";
import { DashboardOnboardingState } from "../dashboard-empty-state";

// The localized Link needs the app-router context in production; render a plain
// anchor here so we can assert the import route without a Next router.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("DashboardOnboardingState", () => {
  it("offers both onboarding paths: add transaction (primary) and import (secondary)", async () => {
    const onAddTransaction = vi.fn();
    renderWithIntl(<DashboardOnboardingState onAddTransaction={onAddTransaction} />);

    // Secondary CTA links to the connections/import route (surfaces import at onboarding).
    expect(screen.getByTestId("dashboard-empty-import")).toHaveAttribute("href", "/settings/connections");

    // Primary CTA opens the add-transaction modal.
    const user = userEvent.setup();
    await user.click(screen.getByTestId("dashboard-empty-add"));
    expect(onAddTransaction).toHaveBeenCalledTimes(1);
  });

  it("renders the localized onboarding copy (es)", () => {
    renderWithIntl(<DashboardOnboardingState onAddTransaction={vi.fn()} />);

    expect(screen.getByText("Comienza a seguir tu portafolio")).toBeInTheDocument();
    expect(screen.getByText("Agregar primera transacción")).toBeInTheDocument();
    expect(screen.getByText("Importar extracto del bróker")).toBeInTheDocument();
  });
});
