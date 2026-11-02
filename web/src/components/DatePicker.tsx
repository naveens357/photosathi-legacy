"use client";
/**
 * Pick one or more shoot days on a calendar (D-068), with the creator's
 * taken days struck through and not pickable. Used by the booking form
 * and the "Who's free" page. Picked days are listed under the calendar
 * in AD and Bikram Sambat (D-061), each with a remove button.
 */
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { formatBS } from "@/lib/nepaliDate";

import { type DayState, isoDay, MonthCalendar } from "./MonthCalendar";

// The API's availability window is 120 days, about four months.
const MONTHS_AHEAD = 4;

export function DatePicker({
  value,
  onToggle,
  onClear,
  creatorId,
  max,
  label = "Shoot days",
}: {
  /** Picked days, YYYY-MM-DD, sorted. */
  value: string[];
  onToggle: (iso: string) => void;
  onClear?: () => void;
  /** Whose taken days to strike through; none for "Who's free". */
  creatorId?: number;
  /** Most days that can be picked. */
  max?: number;
  label?: string;
}) {
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (!creatorId) return;
    api<{ unavailable: string[] }>(`/api/v1/creators/${creatorId}/availability/?days=120`)
      .then((data) => setUnavailable(new Set(data.unavailable)))
      .catch(() => setUnavailable(new Set()));
  }, [creatorId]);

  const today = isoDay(new Date());
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const full = max !== undefined && value.length >= max;
  const stateOf = (iso: string): DayState => {
    if (value.includes(iso)) return "selected";
    // Today can't be booked any more, and taken days can't be picked.
    if (iso <= today || unavailable.has(iso)) return "unavailable";
    return full ? "unavailable" : "free";
  };

  return (
    <fieldset className="relative space-y-3">
      {/* The legend is the fieldset's first child so it names the group. */}
      <legend className="type-body-sm float-left pt-1.5 font-medium">{label}</legend>
      <div className="flex items-center justify-end gap-2">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setOffset((o) => Math.max(0, o - 1))}
            disabled={offset === 0}
            className="grid h-8 w-8 place-items-center rounded-md border border-line hover:bg-sunken disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            <span className="sr-only">Earlier month</span>
          </button>
          <button
            type="button"
            onClick={() => setOffset((o) => Math.min(MONTHS_AHEAD - 1, o + 1))}
            disabled={offset >= MONTHS_AHEAD - 1}
            className="grid h-8 w-8 place-items-center rounded-md border border-line hover:bg-sunken disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
            <span className="sr-only">Later month</span>
          </button>
        </div>
      </div>
      <div className="clear-left">
        <MonthCalendar month={month} stateOf={stateOf} onPick={(iso) => onToggle(iso)} />
      </div>
      {value.length === 0 ? (
        <p className="type-body-sm text-muted">
          Tap one day, or several for a longer job{max ? ` (up to ${max})` : ""}.
        </p>
      ) : (
        <div className="space-y-2">
          <ul className="flex flex-wrap gap-1.5" aria-label="Picked days">
            {value.map((iso) => (
              <li key={iso}>
                <button
                  type="button"
                  onClick={() => onToggle(iso)}
                  className="type-body-sm inline-flex items-center gap-1 rounded-full border border-brand bg-brand-soft py-1 pr-1.5 pl-3 text-brand-text hover:bg-brand hover:text-on-brand"
                >
                  {formatDate(iso)}
                  <span className="text-[11px] opacity-80">({formatBS(iso)})</span>
                  <X className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">Remove this day</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="type-body-sm text-muted">
            {value.length} day{value.length === 1 ? "" : "s"} picked
            {onClear && (
              <>
                {" · "}
                <button type="button" onClick={onClear} className="text-brand-text hover:underline">
                  Clear
                </button>
              </>
            )}
          </p>
        </div>
      )}
    </fieldset>
  );
}
