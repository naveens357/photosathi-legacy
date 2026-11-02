"use client";
/**
 * Public availability on a creator's profile (D-037): the next few months
 * with unavailable days struck through, so clients pick a free date before
 * requesting. The API also refuses unavailable dates, so this is a guide,
 * not the rule.
 *
 * D-068: clients and studios can tap free days here (one, or several for
 * a longer job) and press "Request booking" to open the booking form with
 * those days already picked.
 */
import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { MAX_BOOKING_DAYS, OPEN_BOOKING_EVENT, usePickedDates } from "@/lib/pickedDates";

import { type DayState, isoDay, MonthCalendar } from "./MonthCalendar";
import { Button } from "./ui";

// The API shows up to 120 days ahead; that covers this month and three more.
const MONTHS_AHEAD = 3;

export function AvailabilityCalendar({ creatorId }: { creatorId: number }) {
  const [unavailable, setUnavailable] = useState<Set<string> | null>(null);
  const [offset, setOffset] = useState(0);
  const { user } = useAuth();
  const [picked, setPicked, toggle] = usePickedDates(creatorId);
  // Only people who can hire pick days (D-025); a creator viewing their own
  // profile edits availability in My studio instead.
  const [ownProfileId, setOwnProfileId] = useState<number | null>(null);
  useEffect(() => {
    if (user?.role !== "creator") return;
    api<{ id: number }>("/api/v1/creators/me/")
      .then((me) => setOwnProfileId(me.id))
      .catch(() => {});
  }, [user]);
  const canPick =
    (user?.role === "client" || user?.creator_kind === "studio") && ownProfileId !== creatorId;
  const full = picked.length >= MAX_BOOKING_DAYS;

  useEffect(() => {
    api<{ unavailable: string[] }>(`/api/v1/creators/${creatorId}/availability/?days=120`)
      .then((data) => setUnavailable(new Set(data.unavailable)))
      .catch(() => setUnavailable(new Set()));
  }, [creatorId]);

  const now = new Date();
  const month = (extra: number) => new Date(now.getFullYear(), now.getMonth() + offset + extra, 1);
  const today = isoDay(new Date());
  // Picks show only to people who can book; at the 14-day limit the other
  // days stop being tappable rather than ignoring taps.
  const stateOf = (iso: string): DayState =>
    canPick && picked.includes(iso)
      ? "selected"
      : unavailable?.has(iso) || (canPick && (iso <= today || full))
        ? "unavailable"
        : "free";
  const onPick = canPick
    ? (iso: string) => {
        if (!picked.includes(iso) && picked.length >= MAX_BOOKING_DAYS) return;
        toggle(iso);
      }
    : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="type-body-sm flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-line bg-surface" aria-hidden />
            Available
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-sunken" aria-hidden />
            <span className="line-through">Unavailable</span>
          </span>
        </p>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setOffset((o) => Math.max(0, o - 1))}
            disabled={offset === 0}
            className="grid h-9 w-9 place-items-center rounded-md border border-line hover:bg-sunken disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            <span className="sr-only">Earlier months</span>
          </button>
          <button
            type="button"
            onClick={() => setOffset((o) => Math.min(MONTHS_AHEAD - 1, o + 1))}
            disabled={offset >= MONTHS_AHEAD - 1}
            className="grid h-9 w-9 place-items-center rounded-md border border-line hover:bg-sunken disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
            <span className="sr-only">Later months</span>
          </button>
        </div>
      </div>
      {unavailable === null ? (
        <p className="type-body-sm text-muted">Loading availability…</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          <MonthCalendar month={month(0)} stateOf={stateOf} onPick={onPick} />
          <div className="hidden sm:block">
            <MonthCalendar month={month(1)} stateOf={stateOf} onPick={onPick} />
          </div>
        </div>
      )}
      {canPick && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-sunken px-4 py-3">
          <p className="type-body-sm text-muted" aria-live="polite">
            {picked.length === 0
              ? "Tap a free day to book it, or several for a longer job."
              : `${picked.length} day${picked.length === 1 ? "" : "s"} picked${full ? ` (the most for one booking)` : ""}`}
          </p>
          {picked.length > 0 && (
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPicked([])}>
                Clear
              </Button>
              <Button
                size="sm"
                icon={CalendarPlus}
                onClick={() => window.dispatchEvent(new Event(OPEN_BOOKING_EVENT))}
              >
                Request booking
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
