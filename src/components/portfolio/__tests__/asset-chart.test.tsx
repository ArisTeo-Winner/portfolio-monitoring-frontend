"use client";

import { screen, waitFor } from "@testing-library/react";
import { renderWithIntl } from "@/test/intl";
import _userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AssetChart } from "@/components/portfolio/asset-chart";
import { apiRequest } from "@/lib/api/client";
import type { AssetHistoryPoint, AssetMarkerPoint } from "@/types/portfolio-chart";

// ── lightweight-charts mock ────────────────────────────────────────────────
const chartMock = vi.hoisted(() => ({
  setData: vi.fn(),
  setMarkers: vi.fn(),
  fitContent: vi.fn(),
  remove: vi.fn(),
  addSeries: vi.fn(),
  applyOptions: vi.fn(),
  // Keyboard-cursor API (WCAG 2.1.1) used by the component's a11y handlers.
  priceToCoordinate: vi.fn(() => 0),
}));

const createSeriesMarkersMock = vi.hoisted(() => vi.fn());

vi.mock("lightweight-charts", () => {
  chartMock.addSeries.mockReturnValue(chartMock);

  return {
    createChart: vi.fn(() => ({
      addSeries: chartMock.addSeries,
      remove: chartMock.remove,
      timeScale: () => ({ fitContent: chartMock.fitContent, timeToCoordinate: vi.fn(() => 0) }),
      subscribeCrosshairMove: vi.fn(),
      unsubscribeCrosshairMove: vi.fn(),
      priceScale: () => ({ applyOptions: vi.fn() }),
      // Keyboard-cursor API (WCAG 2.1.1) used by the component's a11y handlers.
      setCrosshairPosition: vi.fn(),
      clearCrosshairPosition: vi.fn(),
    })),
    createSeriesMarkers: createSeriesMarkersMock.mockReturnValue({
      setMarkers: chartMock.setMarkers,
      detach: vi.fn(),
    }),
    AreaSeries: "AreaSeries",
    ColorType: { Solid: "Solid" },
    CrosshairMode: { Normal: 0 },
    LineType: { Curved: 2 },
    PriceScaleMode: { Normal: 0 },
  };
});

vi.mock("@/lib/api/client", () => ({
  apiRequest: vi.fn(),
}));

// lightweight-config imports lightweight-charts at module level — stub it
vi.mock("@/lib/chart/lightweight-config", () => ({
  baseChartOptions: {},
  areaSeriesOptions: {},
  areaColorsFor: (negative: boolean) => ({ lineColor: negative ? "#EA3943" : "#16C784" }),
  CHART_THEME: { background: "transparent" },
}));

const mockedApiRequest = vi.mocked(apiRequest);

// ── fixtures ───────────────────────────────────────────────────────────────
const HISTORY: AssetHistoryPoint[] = [
  { time: 1771455644, value: 28.58 },
  { time: 1771459305, value: 28.64 },
  { time: 1779224441, value: 47.92 },
];

const MARKERS: AssetMarkerPoint[] = [
  {
    time: 1768985100,
    position: "belowBar",
    color: "#16a34a",
    shape: "arrowUp",
    text: "BUY 1 HYPE @ 21.18",
  },
];

function mockSuccess(history: AssetHistoryPoint[] = HISTORY, markers: AssetMarkerPoint[] = MARKERS) {
  mockedApiRequest.mockImplementation(async (url: string) => {
    if (String(url).includes("/markers")) return markers;
    return history;
  });
}

// ── tests ──────────────────────────────────────────────────────────────────
describe("AssetChart", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chartMock.addSeries.mockReturnValue(chartMock);
    createSeriesMarkersMock.mockReturnValue({
      setMarkers: chartMock.setMarkers,
      detach: vi.fn(),
    });
  });

  it("shows loading skeleton while fetching", () => {
    mockedApiRequest.mockImplementation(() => new Promise(() => {})); // never resolves
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    // loading state renders an animated div, no error/empty text
    expect(screen.queryByText(/historial/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/sin datos/i)).not.toBeInTheDocument();
  });

  it("shows error message when API fails", async () => {
    mockedApiRequest.mockRejectedValue(new Error("500 Server Error"));
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    await waitFor(() => {
      expect(screen.getByText("No fue posible cargar el historial de precio.")).toBeInTheDocument();
    });
  });

  it("shows empty state when history array is empty", async () => {
    mockedApiRequest.mockResolvedValue([]);
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    await waitFor(() => {
      expect(screen.getByText("Sin datos históricos disponibles.")).toBeInTheDocument();
    });
  });

  it("feeds flat history array directly to chart series", async () => {
    mockSuccess();
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    await waitFor(() => {
      expect(chartMock.setData).toHaveBeenCalledWith(
        HISTORY.map((p) => ({ time: p.time, value: p.value })),
      );
    });
  });

  it("preserves exact time/value from backend without rounding", async () => {
    const precise: AssetHistoryPoint[] = [
      { time: 1771455644, value: 28.580001 },
      { time: 1779224441, value: 47.923456 },
    ];
    mockSuccess(precise);
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    await waitFor(() => {
      expect(chartMock.setData).toHaveBeenCalledWith(
        precise.map((p) => ({ time: p.time, value: p.value })),
      );
    });
  });

  it("passes pre-formatted markers directly to lightweight-charts without re-mapping", async () => {
    mockSuccess();
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    await waitFor(() => {
      expect(chartMock.setMarkers).toHaveBeenCalledWith(
        MARKERS.map((m) => ({ ...m, time: m.time })),
      );
    });
  });

  it("clears markers when backend returns empty markers array", async () => {
    mockSuccess(HISTORY, []);
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    await waitFor(() => {
      expect(chartMock.setMarkers).toHaveBeenCalledWith([]);
    });
  });

  it("calls history and markers endpoints with correct symbol", async () => {
    mockSuccess();
    renderWithIntl(<AssetChart symbol="ETH" range="1S" />);

    await waitFor(() => expect(mockedApiRequest).toHaveBeenCalledTimes(2));

    const calls = mockedApiRequest.mock.calls.map((c) => c[0] as string);
    expect(calls.some((u) => u.includes("/ETH/") && u.includes("range=1S") && u.includes("/history"))).toBe(true);
    expect(calls.some((u) => u.includes("/ETH/") && u.includes("range=1S") && u.includes("/markers"))).toBe(true);
  });

  it("works for stock symbol (AAPL)", async () => {
    const stockHistory: AssetHistoryPoint[] = [
      { time: 1771455644, value: 192.35 },
      { time: 1771542044, value: 194.10 },
    ];
    mockSuccess(stockHistory, []);
    renderWithIntl(<AssetChart symbol="AAPL" range="1M" />);

    await waitFor(() => {
      expect(chartMock.setData).toHaveBeenCalledWith(
        stockHistory.map((p) => ({ time: p.time, value: p.value })),
      );
    });
  });

  it("clips the leading $0 (pre-purchase) segment before feeding the series", async () => {
    // Holdings-value series: $0 before the buy, then the real position value.
    const withLeadingZeros: AssetHistoryPoint[] = [
      { time: 1771455644, value: 0 },
      { time: 1771459305, value: 0 },
      { time: 1779224441, value: 356.7 },
      { time: 1779310841, value: 330.5 },
    ];
    mockSuccess(withLeadingZeros, []);
    renderWithIntl(<AssetChart symbol="GOOG" range="6M" />);

    await waitFor(() => {
      expect(chartMock.setData).toHaveBeenCalledWith([
        { time: 1779224441, value: 356.7 },
        { time: 1779310841, value: 330.5 },
      ]);
    });
  });

  it("paints the series red when the holding is at a loss", async () => {
    mockSuccess();
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" isLoss />);

    await waitFor(() => {
      expect(chartMock.applyOptions).toHaveBeenCalledWith(
        expect.objectContaining({ lineColor: "#EA3943" }),
      );
    });
  });

  it("paints the series green when the holding is in profit", async () => {
    mockSuccess();
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" isLoss={false} />);

    await waitFor(() => {
      expect(chartMock.applyOptions).toHaveBeenCalledWith(
        expect.objectContaining({ lineColor: "#16C784" }),
      );
    });
  });

  it("updates chart data when range prop changes", async () => {
    const history90: AssetHistoryPoint[] = [{ time: 1775000000, value: 45.0 }];
    const history7: AssetHistoryPoint[] = [{ time: 1779000000, value: 48.5 }];

    mockedApiRequest.mockImplementation(async (url: string) => {
      if (String(url).includes("/markers")) return [];
      if (String(url).includes("range=1S")) return history7;
      return history90;
    });

    const { rerender } = renderWithIntl(<AssetChart symbol="HYPE" range="3M" />);

    await waitFor(() => {
      expect(chartMock.setData).toHaveBeenCalledWith(
        history90.map((p) => ({ time: p.time, value: p.value })),
      );
    });

    rerender(<AssetChart symbol="HYPE" range="1S" />);

    await waitFor(() => {
      expect(chartMock.setData).toHaveBeenLastCalledWith(
        history7.map((p) => ({ time: p.time, value: p.value })),
      );
    });
  });

  it("exposes an accessible summary and announces points via keyboard (WCAG 1.1.1 / 2.1.1)", async () => {
    mockSuccess(HISTORY, []);
    renderWithIntl(<AssetChart symbol="HYPE" range="ALL" />);

    await waitFor(() => expect(chartMock.setData).toHaveBeenCalled());

    // #1 — text alternative: focusable role="img" whose name names the asset.
    const img = screen.getByRole("img");
    expect(img).toHaveAttribute("tabindex", "0");
    expect(img.getAttribute("aria-label")).toContain("HYPE");

    // #4 — keyboard: an arrow key moves the cursor (drives the chart) and the
    // polite live region announces the focused point.
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status.textContent).toBe("");

    const user = _userEvent.setup();
    img.focus();
    await user.keyboard("{End}");

    await waitFor(() => expect(chartMock.priceToCoordinate).toHaveBeenCalled());
    expect(status.textContent?.length).toBeGreaterThan(0);
  });
});
