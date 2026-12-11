"use client";

import { AreaSeries, createChart, createSeriesMarkers, PriceScaleMode } from "lightweight-charts";
import type {
  IChartApi,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  MouseEventParams,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { areaColorsFor, areaSeriesOptions, baseChartOptions, CHART_THEME } from "@/lib/chart/lightweight-config";
import { useAssetChart } from "@/features/portfolio/hooks/use-asset-chart";
import { clipToPositionStart } from "@/features/portfolio/lib/range-utils";
import type { ChartRange } from "@/types/portfolio-chart";
import { formatCurrency } from "@/lib/utils/format";
import { formatMoneyInCurrency } from "@/lib/utils/currency";

const CHART_HEIGHT = "h-[240px] md:h-[300px] lg:h-[360px]";

type TooltipState = {
  visible: boolean;
  x: number;
  y: number;
  time: number;
  value: number;
};

const INITIAL_TOOLTIP: TooltipState = { visible: false, x: 0, y: 0, time: 0, value: 0 };

type DataPoint = { time: number; value: number };

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

type Props = {
  symbol: string;
  range: ChartRange;
  scaleMode?: "linear" | "log";
  /** Holding is at a loss → paint the line + fill red instead of green. */
  isLoss?: boolean;
};

export function AssetChart({ symbol, range, scaleMode = "linear", isLoss = false }: Props) {
  const { history, markers, currency, loading, error } = useAssetChart(symbol, range);
  const t = useTranslations("charts");
  const format = useFormatter();
  const formatTooltipDate = (unixSeconds: number) =>
    format.dateTime(new Date(unixSeconds * 1000), {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  // Captures the mount-time P&L sign so the create-once chart effect can pick the
  // right colors at creation (no green flash) without listing isLoss in its deps.
  // Later sign changes are handled by the recolor effect below.
  const isLossRef = useRef(isLoss);

  // Recorta el tramo "sin posición" (valor 0 antes de la compra) para que la
  // línea arranque en la entrada real, igual que Google Finance. Así se elimina
  // la línea plana en $0, el salto vertical en la compra y el eje Y arranca en
  // la banda de precio real en lugar de en $0.
  const displayHistory = useMemo(
    () => clipToPositionStart((history as DataPoint[] | null) ?? []),
    [history],
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  // Always-fresh snapshot of current data for the crosshair handler
  const historyRef = useRef<DataPoint[]>([]);

  const [tooltip, setTooltip] = useState<TooltipState>(INITIAL_TOOLTIP);
  // Keyboard cursor over the series (WCAG 2.1.1): index into displayHistory of
  // the point the arrow keys are inspecting, and the text the aria-live region
  // announces for it. -1 = no point focused.
  const [kbIndex, setKbIndex] = useState(-1);
  const [liveText, setLiveText] = useState("");
  const instructionsId = useId();

  const formatValue = (value: number) =>
    currency ? formatMoneyInCurrency(value, currency) : formatCurrency(value);

  // Text alternative for the canvas (WCAG 1.1.1): a one-line summary of the
  // series so a screen reader announces what the chart shows on focus.
  const summaryLabel = useMemo(() => {
    const data = displayHistory;
    if (!data.length) return t("a11y.summaryEmpty", { symbol });
    const fmt = (value: number) =>
      currency ? formatMoneyInCurrency(value, currency) : formatCurrency(value);
    const start = data[0].value;
    const end = data[data.length - 1].value;
    let min = start;
    let max = start;
    for (const p of data) {
      if (p.value < min) min = p.value;
      if (p.value > max) max = p.value;
    }
    const pct = start !== 0 ? ((end - start) / Math.abs(start)) * 100 : 0;
    const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
    return t("a11y.summary", {
      symbol,
      range: t(`range.${range}`),
      start: fmt(start),
      end: fmt(end),
      change: `${sign}${Math.abs(pct).toFixed(2)}%`,
      min: fmt(min),
      max: fmt(max),
    });
  }, [displayHistory, currency, range, symbol, t]);

  // Move the keyboard cursor to an absolute index: syncs the visual crosshair +
  // floating tooltip and announces the point through the aria-live region.
  const moveCursorTo = (index: number) => {
    const data = historyRef.current;
    if (!data.length) return;
    const i = clamp(index, 0, data.length - 1);
    const point = data[i];
    setKbIndex(i);
    setLiveText(t("a11y.point", { date: formatTooltipDate(point.time), value: formatValue(point.value) }));
    const chart = chartRef.current;
    const series = seriesRef.current;
    const shell = shellRef.current;
    if (!chart || !series) return;
    chart.setCrosshairPosition(point.value, point.time as UTCTimestamp, series);
    const xc = chart.timeScale().timeToCoordinate(point.time as UTCTimestamp);
    const yc = series.priceToCoordinate(point.value);
    if (xc != null && yc != null && shell) {
      const x = clamp(xc + 18, 16, shell.clientWidth - 210);
      const y = clamp(yc + 18, 16, shell.clientHeight - 96);
      setTooltip({ visible: true, x, y, time: point.time, value: point.value });
    }
  };

  const clearCursor = () => {
    setKbIndex(-1);
    setLiveText("");
    setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    chartRef.current?.clearCrosshairPosition();
  };

  const handleChartKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = historyRef.current.length - 1;
    if (last < 0) return;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        event.preventDefault();
        moveCursorTo(kbIndex < 0 ? last : kbIndex + 1);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        event.preventDefault();
        moveCursorTo(kbIndex < 0 ? last : kbIndex - 1);
        break;
      case "Home":
        event.preventDefault();
        moveCursorTo(0);
        break;
      case "End":
        event.preventDefault();
        moveCursorTo(last);
        break;
      case "Escape":
        clearCursor();
        break;
    }
  };

  // Keep historyRef in sync with latest (clipped) data; reset the keyboard
  // cursor + crosshair when the series changes (e.g. the user switches range).
  useEffect(() => {
    historyRef.current = displayHistory;
    setKbIndex(-1);
    setLiveText("");
    setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    chartRef.current?.clearCrosshairPosition();
  }, [displayHistory]);

  // Initialize chart once on mount — never recreate
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, baseChartOptions);
    chartRef.current = chart;

    const series = chart.addSeries(AreaSeries, { ...areaSeriesOptions, ...areaColorsFor(isLossRef.current) });
    seriesRef.current = series;
    markersPluginRef.current = createSeriesMarkers(series);

    // Custom floating tooltip
    const crosshairHandler = (param: MouseEventParams<Time>) => {
      const shell = shellRef.current;
      if (!param.point || typeof param.time !== "number" || !shell) {
        setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const datum = param.seriesData.get(series) as { value?: number } | undefined;
      const value = datum?.value;
      if (value === undefined) {
        setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const x = clamp(param.point.x + 18, 16, shell.clientWidth - 210);
      const y = clamp(param.point.y + 18, 16, shell.clientHeight - 96);
      setTooltip({ visible: true, x, y, time: param.time, value });
    };

    chart.subscribeCrosshairMove(crosshairHandler);

    const ro = new ResizeObserver(() => {
      chart.timeScale().fitContent();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.unsubscribeCrosshairMove(crosshairHandler);
      markersPluginRef.current?.detach();
      markersPluginRef.current = null;
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  // Apply scale mode without recreating the chart
  useEffect(() => {
    chartRef.current?.priceScale("right").applyOptions({
      mode: scaleMode === "log" ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
    });
  }, [scaleMode]);

  // Recolor the series green/red when the holding's P&L sign changes, without
  // recreating the chart.
  useEffect(() => {
    seriesRef.current?.applyOptions(areaColorsFor(isLoss));
  }, [isLoss]);

  // Update series data when history changes — backend guarantees ascending order
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;

    if (!displayHistory.length) {
      series.setData([]);
      return;
    }

    series.setData(
      displayHistory.map((p) => ({
        time: p.time as UTCTimestamp,
        value: p.value,
      })),
    );

    chart.timeScale().fitContent();
  }, [displayHistory]);

  // Update markers when markers response changes
  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin) return;

    if (!markers?.length) {
      plugin.setMarkers([]);
      return;
    }

    plugin.setMarkers(
      markers.map((m) => ({ ...m, time: m.time as UTCTimestamp })),
    );
  }, [markers]);

  const showLoading = loading;
  const showError = !loading && !!error;
  const showEmpty = !loading && !error && !displayHistory.length;
  const showChart = !loading && !error && !!displayHistory.length;

  return (
    <>
      {showLoading ? (
        <div
          className={`${CHART_HEIGHT} w-full animate-pulse rounded-xl`}
          style={{
            backgroundColor:
              CHART_THEME.background === "transparent"
                ? "rgba(255,255,255,0.03)"
                : CHART_THEME.background,
          }}
        />
      ) : null}

      {showError ? (
        <div className={`${CHART_HEIGHT} flex items-center justify-center`}>
          <p className="text-[0.82rem] text-fintech-muted">
            {t("priceLoadError")}
          </p>
        </div>
      ) : null}

      {showEmpty ? (
        <div className={`${CHART_HEIGHT} flex items-center justify-center`}>
          <p className="text-[0.82rem] text-fintech-muted">
            {t("noHistory")}
          </p>
        </div>
      ) : null}

      {/* Shell keeps relative positioning for the tooltip overlay */}
      <div
        className={`relative ${showChart ? "" : "hidden"}`}
        onMouseLeave={() =>
          setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev))
        }
        ref={shellRef}
      >
        {/* Currency of the Y axis (ADR-0044 F3 meta.currency), so the reader
            knows the scale — the values are in the user's base currency. */}
        {currency ? (
          <span className="pointer-events-none absolute right-3 top-2 z-10 rounded-md bg-white/[0.06] px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-fintech-muted">
            {currency}
          </span>
        ) : null}
        {tooltip.visible ? (
          <div
            className="pointer-events-none absolute z-10 min-w-[180px] rounded-[0.9rem] bg-[#13161b]/95 px-4 py-3 shadow-[0_18px_36px_rgba(0,0,0,0.28)] backdrop-blur-xl"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.18em] text-fintech-muted">
              {formatTooltipDate(tooltip.time)}
            </p>
            <p className="mt-2 text-[0.95rem] font-semibold text-white">
              {formatValue(tooltip.value)}
            </p>
          </div>
        ) : null}

        {/* Always mounted so the init useEffect can attach the chart on first render */}
        <div
          ref={containerRef}
          aria-describedby={instructionsId}
          aria-label={summaryLabel}
          className={CHART_HEIGHT}
          onBlur={clearCursor}
          onKeyDown={handleChartKeyDown}
          role="img"
          tabIndex={showChart ? 0 : -1}
        />
        <p className="sr-only" id={instructionsId}>
          {t("a11y.instructions")}
        </p>
        <div aria-live="polite" className="sr-only" role="status">
          {liveText}
        </div>
      </div>
    </>
  );
}
