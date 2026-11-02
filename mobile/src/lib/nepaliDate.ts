/**
 * Bikram Sambat (BS) dates next to the usual AD ones (D-061).
 *
 * Weddings, pasni and bratabandha are planned by the Nepali calendar, so
 * shoot dates show both, e.g. "12 Dec 2026 (26 Mangsir 2083)". The
 * conversion uses the published BS month-length table in
 * nepali-date-converter (pinned to an exact version). Everything stored
 * and sent to the API stays AD (YYYY-MM-DD); BS is only for reading.
 * Kept identical to the website's web/src/lib/nepaliDate.ts.
 */
import NepaliDate from "nepali-date-converter";

import { formatDate } from "./format";

/** A local-midnight Date from "YYYY-MM-DD", avoiding time-zone shifts. */
function fromIso(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** The BS date, e.g. "26 Mangsir 2083", or "" outside the table's years. */
export function formatBS(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new NepaliDate(fromIso(iso)).format("D MMMM YYYY");
  } catch {
    return "";
  }
}

/** "12 Dec 2026 (26 Mangsir 2083)": AD first, BS after when known. */
export function formatDateBoth(iso: string | null | undefined): string {
  const ad = formatDate(iso);
  const bs = formatBS(iso);
  return bs ? `${ad} (${bs})` : ad;
}

/** The BS day of the month for an AD date (calendar cells). */
export function bsDay(date: Date): number | null {
  try {
    return new NepaliDate(date).getBS().date;
  } catch {
    return null;
  }
}

/** The BS months an AD month spans, e.g. "Kartik – Mangsir 2083". */
export function bsMonthSpan(first: Date, last: Date): string {
  try {
    const start = new NepaliDate(first);
    const end = new NepaliDate(last);
    const startText = start.format(start.getYear() === end.getYear() ? "MMMM" : "MMMM YYYY");
    return `${startText} – ${end.format("MMMM YYYY")}`;
  } catch {
    return "";
  }
}

/**
 * One day as "12 Dec 2026 (26 Mangsir 2083)", or several as
 * "12 Dec 2026 (26 Mangsir 2083) + 2 more days" (D-068).
 */
export function formatDays(days: string[] | null | undefined, fallback?: string): string {
  const list = days && days.length ? days : fallback ? [fallback] : [];
  if (list.length === 0) return "";
  const first = formatDateBoth(list[0]);
  const more = list.length - 1;
  return more ? `${first} + ${more} more day${more > 1 ? "s" : ""}` : first;
}
