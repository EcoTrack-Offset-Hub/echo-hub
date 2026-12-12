"use client";

import React, { useId, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { BarChart3 } from "lucide-react";

export interface TrendDataPoint {
  period: string;
  month: string;
  shortMonth?: string;
  emissions: number;
  emissionsExact?: string;
  hasData?: boolean;
  recordCount?: number;
}

interface EmissionsTrendChartProps {
  className?: string;
  data?: TrendDataPoint[];
  range: "3M" | "6M" | "12M";
  onRangeChange: (range: "3M" | "6M" | "12M") => void;
  hasEnoughData?: boolean;
  emptyMessage?: string;
}

export const EmissionsTrendChart: React.FC<EmissionsTrendChartProps> = ({
  className,
  data = [],
  range,
  onRangeChange,
  hasEnoughData = true,
  emptyMessage = "Add activity data for another reporting period to view an emissions trend.",
}) => {
  const [activePeriod, setActivePeriod] = useState<string | null>(null);
  const tooltipId = useId();
  // Check if we actually have enough data to draw a trend line
  const validPoints = data.filter((d) => Number.isFinite(d.emissions));
  const showEmpty = !hasEnoughData || validPoints.filter(d=>d.hasData!==false).length < 2;
  const activePoint = validPoints.find(point => point.period === activePeriod);

  // SVG dimensions
  const width = 640;
  const height = 230;
  const padding = { top: 25, right: 30, bottom: 40, left: 45 };

  const values = validPoints.map((p) => p.emissions);
  const maxDataVal = values.length > 0 ? Math.max(...values, 0) : 1;
  // Nice round max ceiling for Y-axis (at least 2.0 as in reference design)
  const maxCeiling = maxDataVal <= 0.5 ? 1.0 : maxDataVal <= 1.0 ? 1.5 : maxDataVal <= 2.0 ? 2.0 : Math.ceil(maxDataVal * 1.2 * 10) / 10;
  const minVal = 0;
  const yRange = maxCeiling - minVal || 1;

  const getX = (index: number) => {
    const usableWidth = width - padding.left - padding.right;
    return validPoints.length <= 1
      ? padding.left + usableWidth / 2
      : padding.left + (index / (validPoints.length - 1)) * usableWidth;
  };

  const getY = (val: number) => {
    const usableHeight = height - padding.top - padding.bottom;
    const normalized = (val - minVal) / yRange;
    return height - padding.bottom - normalized * usableHeight;
  };

  // Build points & area path
  const points = validPoints.map((d, i) => `${getX(i)},${getY(d.emissions)}`).join(" ");
  const lineSegments = validPoints.reduce<string[]>((groups,d,i)=>{ if(d.hasData===false) groups.push(""); else groups[groups.length-1]+=` ${getX(i)},${getY(d.emissions)}`; return groups; },[""]).filter(Boolean);
  const areaPoints =
    validPoints.length > 1 && validPoints.every(d=>d.hasData!==false)
      ? `${points} ${getX(validPoints.length - 1)},${height - padding.bottom} ${getX(0)},${height - padding.bottom}`
      : "";

  // 4 Y-ticks from 0 to maxCeiling
  const yTicks = [
    maxCeiling,
    Number((maxCeiling * 0.75).toFixed(2)),
    Number((maxCeiling * 0.5).toFixed(2)),
    Number((maxCeiling * 0.25).toFixed(2)),
    0,
  ];

  return (
    <div
      role="region"
      aria-label="Emissions Trend"
      className={cn(
        "bg-white p-5 rounded-2xl border border-[#E2E8E3] shadow-xs flex flex-col justify-between",
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6]">
        <div>
          <h3 className="text-sm font-bold text-[#111827]">Emissions Trend</h3>
          <p className="text-xs text-[#5F6B61]">Saved reporting-month totals (tCO₂e); gaps mean no recorded activity.</p>
        </div>

        {/* Time period filter pills */}
        <div className="flex items-center p-0.5 bg-[#F3F4F6] rounded-lg border border-[#E5E7EB] text-xs font-semibold">
          {(["3M", "6M", "12M"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={range === p}
              onClick={() => onRangeChange(p)}
              className={cn(
                "px-2.5 py-1 rounded-md transition-all cursor-pointer",
                range === p
                  ? "bg-[#2E7D32] text-white shadow-xs font-bold"
                  : "text-[#4B5563] hover:text-[#111827]"
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Chart or Empty State */}
      {showEmpty ? (
        <div className="h-56 flex flex-col items-center justify-center text-center p-6 space-y-2">
          <div className="w-10 h-10 rounded-full bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-[#6B7280]" />
          </div>
          <p className="text-sm font-semibold text-[#111827]">Not enough historical data</p>
          <p className="text-xs text-[#6B7280] max-w-xs">{emptyMessage}</p>
        </div>
      ) : (
        <div className="relative w-full pt-4" onMouseLeave={() => setActivePeriod(null)}>
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
            <defs>
              <linearGradient id="trendAreaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2E7D32" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#2E7D32" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Grid lines and Y-axis tick values */}
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={width - padding.right}
                    y2={y}
                    stroke="#F3F4F6"
                    strokeWidth="1.2"
                  />
                  <text
                    x={padding.left - 10}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#4B5563"
                    fontWeight="500"
                  >
                    {tick % 1 === 0 ? tick.toFixed(0) : tick.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {/* Area fill */}
            {areaPoints && <polygon points={areaPoints} fill="url(#trendAreaGradient)" />}

            {/* Line stroke */}
            {lineSegments.map((segment,i)=><polyline key={i} fill="none" stroke="#2E7D32" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={segment} />)}

            {/* Data Points */}
            {validPoints.map((d, i) => {
              const cx = getX(i);
              const cy = getY(d.emissions);
              const label = d.shortMonth || d.month.split(" ")[0];
              const year = d.month.split(" ")[1] || "";

              return (
                <g
                  key={d.period}
                  role="button"
                  tabIndex={0}
                  data-period={d.period}
                  aria-label={d.hasData===false ? `${label} ${year}: No recorded activity` : `${label} ${year}: ${d.emissionsExact || d.emissions.toLocaleString(undefined, { maximumFractionDigits: 11 })} tCO₂e`}
                  aria-describedby={activePeriod === d.period ? tooltipId : undefined}
                  onMouseEnter={() => setActivePeriod(d.period)}
                  onFocus={() => setActivePeriod(d.period)}
                  onBlur={() => setActivePeriod(null)}
                  onKeyDown={event => {
                    if (event.key === "Escape") setActivePeriod(null);
                    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setActivePeriod(d.period); }
                  }}
                  className="cursor-pointer outline-none"
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={d.hasData===false ? 2 : activePeriod === d.period ? 6 : 4}
                    fill={d.hasData===false ? "#CBD5E1" : "#FFFFFF"}
                    stroke="#2E7D32"
                    strokeWidth="2.5"
                    className="transition-[r]"
                  />
                  {/* Tooltip on hover */}
                  <title>{`${label} ${year}: ${d.emissions.toLocaleString(undefined, { maximumFractionDigits: 11 })} tCO₂e`}</title>

                  {/* X Axis Label */}
                  <text
                    x={cx}
                    y={height - padding.bottom + 18}
                    textAnchor="middle"
                    fontSize="11"
                    fill="#6B7280"
                    fontWeight="500"
                  >
                    {label} {year}
                  </text>
                </g>
              );
            })}
          </svg>
          {activePoint && (
            <div
              id={tooltipId}
              role="tooltip"
              className="pointer-events-none absolute z-10 rounded-lg border border-green-200 bg-white px-3 py-2 text-xs text-[#111827] shadow-md"
              style={{
                left: `${Math.max(18, Math.min(82, getX(validPoints.indexOf(activePoint)) / width * 100))}%`,
                top: `${Math.max(20, getY(activePoint.emissions) / height * 100)}%`,
                transform: "translate(-50%, -100%)",
              }}
            >
              <p className="font-semibold">{activePoint.month}</p>
              <p>{activePoint.hasData===false ? "No recorded activity" : `${activePoint.emissionsExact || activePoint.emissions.toLocaleString(undefined, { maximumFractionDigits: 11 })} tCO₂e`}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
