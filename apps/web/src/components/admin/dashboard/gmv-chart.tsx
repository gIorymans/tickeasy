"use client";

import { useTranslations } from "next-intl";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useElementWidth } from "@/hooks/use-element-width";
import { cn } from "@/lib/cn";
import type { DashboardGmvPointDto } from "@/types/admin";
import { labelIndexes, niceCeil, separate } from "./chart-scale";
import { useDayFormat } from "./use-day-format";

const HEIGHT = 288;
const TICKS = [0, 0.25, 0.5, 0.75, 1];
/** Below this width the end labels give way to the plot; the legend still names both lines. */
const DIRECT_LABEL_MIN_WIDTH = 520;

interface GmvLineChartProps {
  points: DashboardGmvPointDto[];
  bucket: "DAY" | "WEEK";
  /** Read by screen readers in place of the drawing. */
  summary: string;
}

/**
 * Line chart of GMV (ADMIN_DESIGN.md Charts): this period in `chart-1`, the previous period in
 * `chart-2` dashed, value axis from 0, horizontal grid only, lines named at their ends. Pointer or
 * arrow keys show one point with both values in a tooltip.
 */
export function GmvLineChart({ points, bucket, summary }: GmvLineChartProps) {
  const t = useTranslations("AdminDashboard.chart");
  const { formatMoney, formatMoneyShort, formatPercentChange } = useAdminFormatters();
  const day = useDayFormat();
  const [containerRef, width] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const showEndLabels = width >= DIRECT_LABEL_MIN_WIDTH;
  const margin = { top: 16, right: showEndLabels ? 84 : 16, bottom: 32, left: 76 };
  const innerWidth = Math.max(0, width - margin.left - margin.right);
  const innerHeight = HEIGHT - margin.top - margin.bottom;
  const count = points.length;
  const max = niceCeil(Math.max(0, ...points.flatMap((point) => [point.gmv, point.previous_gmv])) * 1.05);
  const x = (index: number) => margin.left + (count <= 1 ? innerWidth / 2 : (index * innerWidth) / (count - 1));
  const y = (value: number) => margin.top + innerHeight - (value / max) * innerHeight;
  const pathOf = (value: (point: DashboardGmvPointDto) => number) =>
    points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(value(point)).toFixed(1)}`).join("");
  const label = (date: string) => (bucket === "WEEK" ? t("weekOf", { date: day.full(date) }) : day.full(date));

  const last = points[count - 1];
  const [currentLabelY, previousLabelY] = last ? separate(y(last.gmv), y(last.previous_gmv), 16) : [0, 0];
  const activePoint = active === null ? undefined : points[active];

  const pickFromPointer = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = count <= 1 ? 0 : (event.clientX - box.left) / box.width;
    setActive(Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    if (event.key === "Escape") return setActive(null);
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      return setActive(event.key === "Home" ? 0 : count - 1);
    }
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    setActive((current) => Math.min(count - 1, Math.max(0, (current ?? (move > 0 ? -1 : count)) + move)));
  };

  return (
    <div className="flex flex-col gap-admin-sm">
      <ul aria-hidden className="flex flex-wrap gap-admin-lg text-admin-body-sm text-admin-ink-muted">
        <li className="flex items-center gap-admin-xs">
          <svg width="20" height="8" aria-hidden>
            <line x1="0" x2="20" y1="4" y2="4" strokeWidth="2" className="stroke-admin-chart-1" />
          </svg>
          {t("current")}
        </li>
        <li className="flex items-center gap-admin-xs">
          <svg width="20" height="8" aria-hidden>
            <line x1="0" x2="20" y1="4" y2="4" strokeWidth="2" strokeDasharray="5 4" className="stroke-admin-chart-2" />
          </svg>
          {t("previous")}
        </li>
      </ul>

      <div
        ref={containerRef}
        tabIndex={0}
        role="img"
        aria-label={summary}
        onKeyDown={handleKeyDown}
        onBlur={() => setActive(null)}
        className="relative rounded-admin-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-info"
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden className="block overflow-visible">
            {TICKS.map((tick) => (
              <g key={tick}>
                <line x1={margin.left} x2={margin.left + innerWidth} y1={y(tick * max)} y2={y(tick * max)} strokeWidth="1" className="stroke-admin-chart-grid" />
                <text x={margin.left - 8} y={y(tick * max)} dy="0.32em" textAnchor="end" className="fill-admin-ink-muted text-[12px]">
                  {tick === 0 ? "0" : formatMoneyShort(tick * max)}
                </text>
              </g>
            ))}
            {labelIndexes(count, Math.max(2, Math.min(7, Math.floor(innerWidth / 90)))).map((index) => (
              <text
                key={index}
                x={x(index)}
                y={HEIGHT - 8}
                textAnchor={count > 1 && index === 0 ? "start" : count > 1 && index === count - 1 ? "end" : "middle"}
                className="fill-admin-ink-muted text-[12px]"
              >
                {day.short(points[index]?.date ?? "")}
              </text>
            ))}

            <path d={pathOf((point) => point.previous_gmv)} fill="none" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" className="stroke-admin-chart-2" />
            <path d={pathOf((point) => point.gmv)} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-admin-chart-1" />

            {showEndLabels && last && (
              <>
                <text x={x(count - 1) + 10} y={currentLabelY} dy="0.32em" className="fill-admin-ink text-[12px] font-medium">
                  {t("current")}
                </text>
                <text x={x(count - 1) + 10} y={previousLabelY} dy="0.32em" className="fill-admin-ink-muted text-[12px]">
                  {t("previous")}
                </text>
              </>
            )}

            {activePoint && active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={margin.top} y2={margin.top + innerHeight} strokeWidth="1" className="stroke-admin-ink-muted" />
                <circle cx={x(active)} cy={y(activePoint.previous_gmv)} r="4" strokeWidth="2" className="fill-admin-chart-2 stroke-admin-surface" />
                <circle cx={x(active)} cy={y(activePoint.gmv)} r="4" strokeWidth="2" className="fill-admin-chart-1 stroke-admin-surface" />
              </g>
            )}

            {/* Hit area wider than the lines, so the nearest point follows the pointer anywhere on the plot. */}
            <rect
              x={margin.left}
              y={margin.top}
              width={innerWidth}
              height={innerHeight}
              fill="transparent"
              onPointerMove={pickFromPointer}
              onPointerDown={pickFromPointer}
              onPointerLeave={() => setActive(null)}
            />
          </svg>
        )}

        {activePoint && active !== null && (
          <div
            className={cn(
              "pointer-events-none absolute top-admin-sm z-10 flex min-w-48 flex-col gap-admin-xs rounded-admin-sm border border-admin-border bg-admin-surface px-admin-md py-admin-sm text-admin-body-sm shadow-admin-overlay",
            )}
            style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
          >
            <span className="text-admin-label-md text-admin-ink">{label(activePoint.date)}</span>
            <span className="flex items-center justify-between gap-admin-md">
              <span className="flex items-center gap-admin-xs text-admin-ink-muted">
                <span aria-hidden className="block h-0.5 w-3 bg-admin-chart-1" />
                {t("current")}
              </span>
              <span className="text-admin-number-md text-admin-ink">{formatMoney(activePoint.gmv)}</span>
            </span>
            <span className="flex items-center justify-between gap-admin-md">
              <span className="flex items-center gap-admin-xs text-admin-ink-muted">
                <span aria-hidden className="block h-0.5 w-3 bg-admin-chart-2" />
                {`${t("previous")} · ${day.short(activePoint.previous_date)}`}
              </span>
              <span className="text-admin-number-md text-admin-ink">{formatMoney(activePoint.previous_gmv)}</span>
            </span>
            {activePoint.previous_gmv > 0 && (
              <span className="text-admin-ink-muted">
                {t("change", { change: formatPercentChange((activePoint.gmv - activePoint.previous_gmv) / activePoint.previous_gmv) })}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
