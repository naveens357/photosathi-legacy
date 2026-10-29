"use client";
/**
 * Grouped bar chart: money booked vs money received per month (D-027).
 *
 * Built as plain HTML so it inherits the theme tokens and needs no chart
 * library. Follows the dataviz rules: one y-axis, thin bars with a 2 px
 * gap, a recessive grid, a legend, a hover/focus tooltip per month, and a
 * table view of the same numbers for screen readers and exact reading.
 */
import { useState } from "react";

import { formatNPR } from "@/lib/format";

interface Point {
  month: string; // "YYYY-MM"
  booked: number;
  received: number;
}

const SERIES = [
  { key: "booked", label: "Booked (agreed price, by shoot month)", color: "bg-chart-1" },
  { key: "received", label: "Received (recorded payments)", color: "bg-chart-2" },
] as const;

/** "Nov" or "Nov 26" from "2026-11". */
function monthLabel(month: string, withYear = false): string {
  const [year, number] = month.split("-").map(Number);
  const name = new Date(year, number - 1, 1).toLocaleDateString("en-GB", { month: "short" });
  return withYear ? `${name} ${String(year).slice(2)}` : name;
}

/** Round the axis top up to a clean figure (1, 2 or 5 × 10^n). */
function niceMax(value: number): number {
  if (value <= 0) return 10000;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((m) => m * power >= value) ?? 10;
  return step * power;
}

/** Short NPR for axis ticks: 50k, 1.5L (lakh), as people in Nepal say it. */
function shortNPR(value: number): string {
  if (value >= 100000) return `${+(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `${Math.round(value / 1000)}k`;
  return String(value);
}

export function MonthlyChart({ data, currentMonth }: { data: Point[]; currentMonth: string }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceMax(Math.max(...data.flatMap((p) => [p.booked, p.received])));
  const ticks = [0, top / 2, top];

  return (
    <figure className="space-y-4">
      <figcaption className="sr-only">
        Money booked and received per month, in NPR. A table with the same figures follows.
      </figcaption>
      <ul className="type-body-sm flex flex-wrap gap-x-5 gap-y-1" aria-hidden>
        {SERIES.map((series) => (
          <li key={series.key} className="flex items-center gap-2">
            <span className={`h-3 w-3 rounded-[3px] ${series.color}`} />
            {series.label}
          </li>
        ))}
      </ul>

      {/* Top padding keeps the highest axis label clear of the legend. */}
      <div className="relative flex gap-2 pt-3" aria-hidden>
        {/* Y axis labels, aligned with the grid lines. */}
        <div className="type-caption relative h-48 w-9 shrink-0 text-right text-muted tabular-nums">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {shortNPR(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {ticks.map((tick) => (
            <div
              key={tick}
              className={`absolute inset-x-0 border-t ${tick === 0 ? "border-line-strong" : "border-line"}`}
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div className="relative flex h-48 items-end">
            {data.map((point, index) => (
              <div
                key={point.month}
                className="relative flex h-full flex-1 items-end justify-center gap-[2px]"
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
              >
                {active === index && <div className="absolute inset-0 rounded-sm bg-sunken/70" />}
                {SERIES.map((series) => (
                  <div
                    key={series.key}
                    className={`relative w-[min(14px,30%)] rounded-t-[4px] ${series.color}`}
                    style={{ height: `${(point[series.key] / top) * 100}%` }}
                  />
                ))}
                {active === index && (
                  <div
                    className={`type-body-sm absolute bottom-full z-10 mb-2 w-max rounded-sm border border-line bg-surface px-3 py-2 shadow-md ${
                      index > data.length / 2 ? "right-0" : "left-0"
                    }`}
                  >
                    <p className="font-semibold">{monthLabel(point.month, true)}</p>
                    {SERIES.map((series) => (
                      <p key={series.key} className="flex items-center gap-2 tabular-nums">
                        <span className={`h-2.5 w-2.5 rounded-[2px] ${series.color}`} />
                        {series.key === "booked" ? "Booked" : "Received"}:{" "}
                        {formatNPR(point[series.key])}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="type-caption mt-1 flex text-muted">
            {data.map((point) => (
              <span
                key={point.month}
                className={`flex-1 text-center ${point.month === currentMonth ? "font-semibold text-ink" : ""}`}
              >
                {monthLabel(point.month)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="type-body-sm">
        <summary className="cursor-pointer font-medium text-brand-text">Show as a table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-muted">
              <tr>
                <th className="py-1 pr-4 font-medium">Month</th>
                <th className="py-1 pr-4 font-medium">Booked</th>
                <th className="py-1 font-medium">Received</th>
              </tr>
            </thead>
            <tbody>
              {data.map((point) => (
                <tr key={point.month} className="border-t border-line">
                  <td className="py-1 pr-4">{monthLabel(point.month, true)}</td>
                  <td className="py-1 pr-4">{formatNPR(point.booked)}</td>
                  <td className="py-1">{formatNPR(point.received)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
