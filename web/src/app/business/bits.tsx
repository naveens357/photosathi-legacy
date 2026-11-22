"use client";
/**
 * Small pieces shared by the business manager's tabs (D-078).
 */
import type { ReactNode } from "react";

import { Badge } from "@/components/ui";
import {
  JOB_STATUS_LABEL,
  type JobStatus,
  TASK_STATUS_LABEL,
  type TaskStatus,
} from "@/lib/business";
import { formatNPR } from "@/lib/format";

/** One figure in a box, e.g. "Profit this month". */
export function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "good" | "bad";
}) {
  const color = tone === "good" ? "text-success-text" : tone === "bad" ? "text-danger-text" : "";
  return (
    <div className="rounded-md border border-line bg-surface p-4">
      <p className="type-body-sm text-muted">{label}</p>
      <p className={`type-h3 mt-1 tabular-nums ${color}`}>{value}</p>
      {note && <p className="type-body-sm mt-1 text-muted">{note}</p>}
    </div>
  );
}

/** NPR, with a minus sign for losses. */
export function money(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "-";
  return amount < 0 ? `− ${formatNPR(-amount)}` : formatNPR(amount);
}

const JOB_TONE: Record<JobStatus, "neutral" | "brand" | "success" | "warning" | "info" | "danger"> =
  {
    enquiry: "neutral",
    confirmed: "brand",
    editing: "warning",
    delivered: "info",
    completed: "success",
    cancelled: "danger",
  };

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return <Badge tone={JOB_TONE[status]}>{JOB_STATUS_LABEL[status]}</Badge>;
}

const TASK_TONE: Record<TaskStatus, "neutral" | "warning" | "success"> = {
  todo: "neutral",
  doing: "warning",
  done: "success",
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={TASK_TONE[status]}>{TASK_STATUS_LABEL[status]}</Badge>;
}

/** A table that scrolls sideways on phones instead of squashing. */
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md border border-line">
      <table className="type-body-sm w-full min-w-[560px] text-left">
        <thead className="bg-sunken text-muted">
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className="px-3 py-2 font-semibold">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
