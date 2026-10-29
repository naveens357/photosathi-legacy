/** Booking status as icon + words + colour (never colour alone). */
import { STATUS_LABEL } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

import { Badge, type IconName } from "./ui";

const STYLE: Record<BookingStatus, { tone: "neutral" | "brand" | "success" | "warning" | "danger" | "info"; icon: IconName }> = {
  requested: { tone: "warning", icon: "clock" },
  countered: { tone: "warning", icon: "repeat" },
  confirmed: { tone: "info", icon: "thumbs-up" },
  declined: { tone: "danger", icon: "x-circle" },
  cancelled: { tone: "neutral", icon: "slash" },
  delivered: { tone: "brand", icon: "package" },
  completed: { tone: "success", icon: "check-circle" },
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <Badge label={STATUS_LABEL[status]} tone={STYLE[status].tone} icon={STYLE[status].icon} />;
}
