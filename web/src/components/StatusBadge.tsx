/**
 * Booking status badge: colour, icon and words together, so the status is
 * clear without relying on colour alone (playbook §4, §8).
 */
import {
  Ban,
  CheckCircle2,
  CircleDashed,
  CircleSlash,
  HandCoins,
  PackageCheck,
  ThumbsUp,
} from "lucide-react";

import { STATUS_LABEL } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

import { Badge } from "./ui";

const STYLE = {
  requested: { tone: "warning", icon: CircleDashed },
  countered: { tone: "warning", icon: HandCoins },
  confirmed: { tone: "info", icon: ThumbsUp },
  declined: { tone: "danger", icon: CircleSlash },
  cancelled: { tone: "neutral", icon: Ban },
  delivered: { tone: "brand", icon: PackageCheck },
  completed: { tone: "success", icon: CheckCircle2 },
} as const;

export function StatusBadge({ status }: { status: BookingStatus }) {
  const { tone, icon } = STYLE[status];
  return (
    <Badge tone={tone} icon={icon}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}
