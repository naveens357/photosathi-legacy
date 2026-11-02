"use client";
/**
 * One month as a calendar grid (D-037), shared by the public availability
 * calendar on profiles and the creator's own busy-day editor.
 *
 * Weeks start on Sunday, as on Nepali calendars. Past days are faded.
 * Each day also shows its Bikram Sambat date, small, and the heading
 * names the BS months the AD month spans (D-061).
 * Colour is never the only signal: unavailable days are also struck
 * through and named for screen readers (playbook §4).
 */
import { bsDay, bsMonthSpan } from "@/lib/nepaliDate";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-11-05" for a local date, without time-zone shifts. */
export function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export type DayState = "free" | "unavailable" | "busy" | "booked" | "selected";

const STYLE: Record<DayState, string> = {
  free: "bg-surface text-ink",
  unavailable: "bg-sunken text-muted line-through",
  busy: "bg-brand text-on-brand",
  booked: "bg-neutral-button text-ink line-through",
  // D-068: a day picked for a booking or a "Who's free" search.
  selected:
    "bg-brand text-on-brand font-semibold ring-2 ring-brand ring-offset-1 ring-offset-surface",
};

const LABEL: Record<DayState, string> = {
  free: "available",
  unavailable: "unavailable",
  busy: "marked busy",
  booked: "confirmed booking",
  selected: "picked",
};

export function MonthCalendar({
  month,
  stateOf,
  onPick,
}: {
  /** Any date in the month to show. */
  month: Date;
  stateOf: (iso: string) => DayState;
  /** When given, future days become buttons (the editor). */
  onPick?: (iso: string, state: DayState) => void;
}) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = isoDay(new Date());
  const title = first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const bsTitle = bsMonthSpan(first, new Date(first.getFullYear(), first.getMonth(), daysInMonth));

  return (
    <div className="min-w-0">
      <p className="type-body font-bold">{title}</p>
      <p className="type-caption mb-2 text-muted">{bsTitle}</p>
      <div role="group" aria-label={title} className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <span key={day} aria-hidden className="type-caption py-1 font-semibold text-muted">
            {day}
          </span>
        ))}
        {Array.from({ length: first.getDay() }, (_, i) => (
          <span key={`blank-${i}`} aria-hidden />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const date = new Date(first.getFullYear(), first.getMonth(), i + 1);
          const iso = isoDay(date);
          const past = iso < today;
          const state = past ? "free" : stateOf(iso);
          const label = `${date.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
          })}: ${past ? "past" : LABEL[state]}`;
          const bs = bsDay(date);
          const number = (
            <>
              <span>{i + 1}</span>
              {bs !== null && (
                <span aria-hidden className="text-[10px] leading-none opacity-70">
                  {bs}
                </span>
              )}
            </>
          );
          const base = `type-body-sm flex h-11 flex-col items-center justify-center gap-0.5 rounded-sm tabular-nums ${
            past ? "text-line-strong" : STYLE[state]
          }`;
          if (onPick && !past && state !== "booked" && state !== "unavailable") {
            return (
              <button
                key={iso}
                type="button"
                aria-pressed={state === "busy" || state === "selected"}
                aria-label={label}
                onClick={() => onPick(iso, state)}
                className={`${base} border border-line hover:border-brand-text`}
              >
                {number}
              </button>
            );
          }
          return (
            <span key={iso} role="img" aria-label={label} className={base}>
              {number}
            </span>
          );
        })}
      </div>
    </div>
  );
}
