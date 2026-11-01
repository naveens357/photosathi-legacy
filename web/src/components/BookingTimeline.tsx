/**
 * Where a booking is, as a row of steps (D-064): Requested, Confirmed,
 * Delivered, Completed. Done steps are ticked, the current one is
 * highlighted, and a declined or cancelled booking shows where it stopped.
 * Text names every state, so colour is never the only signal (playbook §4).
 */
import { Check, X } from "lucide-react";

import type { BookingStatus } from "@/lib/types";

const STEPS = ["Requested", "Confirmed", "Delivered", "Completed"];

/** The last main-path step each status has reached (0 = requested). */
const REACHED: Record<BookingStatus, number> = {
  requested: 0,
  countered: 0,
  declined: 0,
  cancelled: 0,
  confirmed: 1,
  delivered: 2,
  completed: 3,
};

type StepState = "done" | "current" | "stopped" | "todo";

export function BookingTimeline({
  status,
  confirmedAt,
}: {
  status: BookingStatus;
  /** Set if it was confirmed before being cancelled. */
  confirmedAt?: string | null;
}) {
  const stopped = status === "declined" || status === "cancelled";
  const reached = status === "cancelled" && confirmedAt ? 1 : REACHED[status];

  function stateOf(i: number): StepState {
    if (stopped) return i <= reached ? "done" : i === reached + 1 ? "stopped" : "todo";
    if (status === "completed" || i < reached) return "done";
    return i === reached ? "current" : "todo";
  }

  function labelOf(i: number, state: StepState): string {
    if (state === "stopped") return status === "declined" ? "Declined" : "Cancelled";
    if (i === 0 && status === "countered") return "New price sent";
    return STEPS[i];
  }

  const SR: Record<StepState, string> = {
    done: "done",
    current: "now",
    stopped: "stopped here",
    todo: "not yet",
  };

  return (
    <ol className="flex items-start" aria-label="Booking progress">
      {STEPS.map((step, i) => {
        const state = stateOf(i);
        return (
          <li key={step} className="flex flex-1 flex-col items-center gap-1.5 text-center">
            <div className="flex w-full items-center">
              <span
                className={`h-0.5 flex-1 ${i === 0 ? "invisible" : i <= reached || state === "stopped" ? "bg-brand" : "bg-line"}`}
              />
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 ${
                  state === "stopped"
                    ? "border-danger-text bg-danger-bg text-danger-text"
                    : state === "done"
                      ? "border-brand bg-brand text-on-brand"
                      : state === "current"
                        ? "border-brand bg-surface text-brand-text"
                        : "border-line bg-surface text-muted"
                }`}
              >
                {state === "stopped" ? (
                  <X className="h-4 w-4" aria-hidden />
                ) : state === "done" ? (
                  <Check className="h-4 w-4" aria-hidden />
                ) : (
                  <span className="type-caption font-semibold">{i + 1}</span>
                )}
              </span>
              <span
                className={`h-0.5 flex-1 ${i === STEPS.length - 1 ? "invisible" : i < reached || (stopped && i === reached) ? "bg-brand" : "bg-line"}`}
              />
            </div>
            <span
              className={`type-caption ${state === "todo" ? "text-muted" : "font-semibold text-ink"}`}
            >
              {labelOf(i, state)}
              <span className="sr-only"> ({SR[state]})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
