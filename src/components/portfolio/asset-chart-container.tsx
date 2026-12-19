"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AssetChart } from "@/components/portfolio/asset-chart";
import { HISTORY_RANGES } from "@/features/portfolio/lib/range-utils";
import type { ChartRange } from "@/types/portfolio-chart";

const RANGES = HISTORY_RANGES;

export function AssetChartContainer({ symbol, isLoss = false }: { symbol: string; isLoss?: boolean }) {
  const t = useTranslations("charts");
  const [range, setRange] = useState<ChartRange>("3M");
  const [scaleMode, setScaleMode] = useState<"linear" | "log">("linear");
  // Active chip tint follows the chart: red when the holding is at a loss.
  const activeChipClass = isLoss ? "bg-[#2a1a1e] text-[#ff6b6b]" : "bg-[#1a1e24] text-[#16C784]";

  return (
    <section className="overflow-hidden rounded-[1.65rem] bg-[#0B0E11] shadow-[0_30px_84px_rgba(0,0,0,0.32)] max-sm:rounded-none">
      <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-4">
        <p className="text-[0.72rem] font-medium uppercase tracking-[0.22em] text-[#71819b]">
          {t("priceHistory")}
        </p>
        <div className="flex items-center gap-1">
          <div aria-label={t("rangeGroupLabel")} className="flex items-center gap-0.5" role="group">
            {RANGES.map((r) => (
              <button
                aria-pressed={range === r.value}
                className={`inline-flex items-center justify-center min-h-[44px] rounded-lg px-2.5 text-[0.6875rem] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5b7cff] ${
                  range === r.value
                    ? activeChipClass
                    : "text-[#71819b] hover:text-[#c4cede]"
                }`}
                key={r.value}
                onClick={() => setRange(r.value)}
                type="button"
              >
                {t(`range.${r.value}`)}
              </button>
            ))}
          </div>
          <div className="h-4 w-px bg-white/10" />
          <button
            aria-pressed={scaleMode === "log"}
            className={`inline-flex items-center justify-center min-h-[44px] rounded-lg px-2.5 text-[0.6875rem] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5b7cff] ${
              scaleMode === "log"
                ? activeChipClass
                : "text-[#71819b] hover:text-[#c4cede]"
            }`}
            aria-label={scaleMode === "log" ? t("toLinear") : t("toLog")}
            onClick={() => setScaleMode((m) => (m === "linear" ? "log" : "linear"))}
            title={scaleMode === "log" ? t("toLinear") : t("toLog")}
            type="button"
          >
            {t("log")}
          </button>
        </div>
      </div>

      <AssetChart symbol={symbol} range={range} scaleMode={scaleMode} isLoss={isLoss} />
    </section>
  );
}
