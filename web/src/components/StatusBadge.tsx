/**
 * Coloured badge for a booking status.
 */
import { STATUS_LABEL } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

import { Badge } from "./ui";

const TONE: Record<BookingStatus, "neutral" | "brand" | "green" | "amber" | "red" | "blue"> = {
  requested: "amber",
  countered: "amber",
  confirmed: "blue",
  declined: "red",
  cancelled: "neutral",
  delivered: "brand",
  completed: "green",
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}
