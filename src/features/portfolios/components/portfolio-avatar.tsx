import type { ReactNode } from "react";
import { PORTFOLIO_COLORS } from "../model/portfolio.rules";
import type { Portfolio } from "../model/portfolio.types";

type AvatarSource = Pick<Portfolio, "id" | "icon" | "colorToken">;

/**
 * Generated 5×5 mirrored pattern (deterministic from the id and the color) or
 * the user's emoji (R11). Decorative: the portfolio name is always next to it.
 */
export function PortfolioAvatar({ portfolio, size = 36 }: { portfolio: AvatarSource; size?: number }) {
  const color = PORTFOLIO_COLORS[portfolio.colorToken] ?? PORTFOLIO_COLORS[1];

  if (portfolio.icon.type === "EMOJI") {
    return (
      <span
        aria-hidden="true"
        className="grid shrink-0 place-items-center rounded-[10px] bg-[#15181e]"
        style={{ width: size, height: size, fontSize: size * 0.52, boxShadow: `inset 0 0 0 2px ${color}` }}
      >
        {portfolio.icon.emoji}
      </span>
    );
  }

  let hash = 2166136261;
  for (const ch of portfolio.id) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  const cells: ReactNode[] = [];
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      if (!((hash >>> (y * 3 + x)) & 1)) continue;
      const opacity = (hash >>> (y + x + 7)) & 1 ? 1 : 0.55;
      for (const xx of x === 2 ? [2] : [x, 4 - x]) {
        cells.push(<rect fill={color} height="1" key={`${xx}-${y}`} opacity={opacity} width="1" x={xx} y={y} />);
      }
    }
  }
  return (
    <svg aria-hidden="true" className="shrink-0 rounded-[10px] bg-[#15181e]" height={size} viewBox="-0.5 -0.5 6 6" width={size}>
      {cells}
    </svg>
  );
}

export function OverviewAvatar({ size = 36 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-[10px] bg-[#17c784] text-[#04140d]" style={{ width: size, height: size }}>
      <svg fill="none" height={size * 0.5} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={size * 0.5}>
        <rect height="7" rx="1" width="7" x="3" y="3" />
        <rect height="7" rx="1" width="7" x="14" y="3" />
        <rect height="7" rx="1" width="7" x="3" y="14" />
        <rect height="7" rx="1" width="7" x="14" y="14" />
      </svg>
    </span>
  );
}
