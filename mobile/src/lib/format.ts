/**
 * Display helpers for prices, dates and labels.
 */
import type { BookingStatus, CreatorProfile, PaymentMethod, ProjectRole, RateType, TeamRole } from "./types";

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
  drone: "Drone pilot",
  designer: "Album designer",
  manager: "Manager",
  other: "Team member",
};

/** Today's date as YYYY-MM-DD (local time), the default payment date. */
export function todayISO(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

/** What each person in a project does (D-044); same words as the website. */
export const PROJECT_ROLE_LABEL: Record<ProjectRole, string> = {
  content: "Content creator / influencer",
  photographer: "Photographer",
  videographer: "Videographer",
  editor: "Editor",
  other: "Other",
};

/**
 * A creator's services in words (D-043), e.g. ["Photo", "Content creation"].
 * One list so the card, profile and compare screens never disagree.
 */
export function serviceNames(
  creator: Pick<CreatorProfile, "offers_photo" | "offers_video" | "offers_content" | "offers_editing"> & {
    offers_drone?: boolean;
  },
): string[] {
  return [
    creator.offers_photo && "Photo",
    creator.offers_video && "Video",
    creator.offers_content && "Content creation",
    creator.offers_editing && "Editing",
    creator.offers_drone && "Drone",
  ].filter((s): s is string => !!s);
}

/** "12,400" in the local digit grouping, e.g. for follower counts. */
export function formatCount(value: number): string {
  return value.toLocaleString("en-IN");
}

/** Words and badge tone for a project's status (D-044); never colour alone. */
export const PROJECT_STATUS: Record<"open" | "done" | "cancelled", { label: string; tone: "info" | "success" | "neutral" }> = {
  open: { label: "Open", tone: "info" },
  done: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/**
 * How long ago something happened, in words: "just now", "5 min ago",
 * "3 h ago", "2 days ago", then the date (D-060 notifications).
 */
export function timeAgo(value: string): string {
  const seconds = (Date.now() - new Date(value).getTime()) / 1000;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  const days = Math.floor(seconds / 86400);
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`;
  return formatDate(value);
}

/**
 * expo-image contentPosition for a cropped photo, from where its subject
 * is ([x%, y%], found at upload: D-075), so people stay in the frame.
 */
export function focusPosition(focus: number[] | null | undefined): { left: `${number}%`; top: `${number}%` } {
  const [x, y] = focus && focus.length === 2 ? focus : [50, 40];
  return { left: `${x}%`, top: `${y}%` };
}
