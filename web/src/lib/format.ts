/**
 * Display helpers for prices, dates and labels.
 */
import type { BookingStatus, PaymentMethod, RateType, TeamRole } from "./types";

/** "NPR 1,25,000": Nepal groups digits in lakhs, like the en-IN locale. */
export function formatNPR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "-";
  return `NPR ${amount.toLocaleString("en-IN")}`;
}

/** "12 Nov 2026" from an ISO date or date-time string. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "14:05" from an ISO date-time. */
export function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export const RATE_LABEL: Record<RateType, string> = {
  hour: "per hour",
  day: "per day",
  package: "package",
};

export const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: "Requested",
  countered: "Counter-offer",
  confirmed: "Confirmed",
  declined: "Declined",
  cancelled: "Cancelled",
  delivered: "Delivered",
  completed: "Completed",
};

/** Initials for an avatar placeholder, e.g. "Anil Rai" -> "AR". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/** Tomorrow's date as YYYY-MM-DD, the earliest bookable date. */
export function tomorrowISO(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  esewa: "eSewa",
  khalti: "Khalti",
  bank: "Bank transfer",
  other: "Other",
};

export const TEAM_ROLE_LABEL: Record<TeamRole, string> = {
  photographer: "Photographer",
  cinematographer: "Cinematographer",
  editor: "Editor",
  assistant: "Assistant",
  other: "Team member",
};

/** Today's date as YYYY-MM-DD (local time), the default payment date. */
export function todayISO(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}
