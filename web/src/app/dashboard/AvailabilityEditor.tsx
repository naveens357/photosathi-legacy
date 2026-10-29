"use client";
/**
 * "Availability" tab in My studio (D-037): tap a day to mark it busy or
 * free it again. Days with a confirmed booking are shown too and can't be
 * changed here; clients can't request any of these days.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { type DayState, MonthCalendar } from "@/components/MonthCalendar";
import { Card, ErrorText } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";

interface BusyDate {
  id: number;
  date: string;
  note: string;
}

const MONTHS_AHEAD = 4;

export function AvailabilityEditor({ creatorId }: { creatorId: number }) {
  const [busy, setBusy] = useState<BusyDate[] | null>(null);
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    Promise.all([
      api<BusyDate[]>("/api/v1/creators/me/busy-dates/"),
      api<{ unavailable: string[] }>(`/api/v1/creators/${creatorId}/availability/?days=120`),
    ])
      .then(([own, publicView]) => {
        setBusy(own);
        setUnavailable(new Set(publicView.unavailable));
      })
      .catch(() => setError("We couldn't load your calendar. Refresh to try again."));
  }, [creatorId]);
  useEffect(load, [load]);

  const busyByDay = new Map((busy ?? []).map((d) => [d.date, d]));
  // Unavailable but not marked busy means a confirmed booking.
  const stateOf = (iso: string): DayState =>
    busyByDay.has(iso) ? "busy" : unavailable.has(iso) ? "booked" : "free";

  async function pick(iso: string, state: DayState) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (state === "busy") {
        await api(`/api/v1/creators/me/busy-dates/${busyByDay.get(iso)!.id}/`, {
          method: "DELETE",
        });
      } else {
        await api("/api/v1/creators/me/busy-dates/", { method: "POST", body: { date: iso } });
      }
      load();
    } catch (err) {
      const errors = fieldErrors(err);
      setError(errors.date ?? errors.form ?? "That didn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const now = new Date();
  const month = (extra: number) => new Date(now.getFullYear(), now.getMonth() + offset + extra, 1);

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="type-h3">Your availability</h2>
          <p className="type-body-sm mt-1 text-muted">
            Tap a day to mark it busy, and tap again to free it. Clients see these days as
            unavailable on your profile and can&apos;t request them. Days with a confirmed booking
            are blocked automatically.
          </p>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setOffset((o) => Math.max(0, o - 1))}
            disabled={offset === 0}
            className="grid h-10 w-10 place-items-center rounded-md border border-line hover:bg-sunken disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            <span className="sr-only">Earlier months</span>
          </button>
          <button
            type="button"
            onClick={() => setOffset((o) => Math.min(MONTHS_AHEAD - 2, o + 1))}
            disabled={offset >= MONTHS_AHEAD - 2}
            className="grid h-10 w-10 place-items-center rounded-md border border-line hover:bg-sunken disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
            <span className="sr-only">Later months</span>
          </button>
        </div>
      </div>
      <p className="type-body-sm flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-brand" aria-hidden /> Marked busy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-neutral-button" aria-hidden />
          <span className="line-through">Confirmed booking</span>
        </span>
      </p>
      <ErrorText message={error} />
      {busy === null ? (
        <p className="type-body-sm text-muted">Loading your calendar…</p>
      ) : (
        <div className={`grid gap-6 sm:grid-cols-2 ${saving ? "opacity-60" : ""}`}>
          <MonthCalendar month={month(0)} stateOf={stateOf} onPick={pick} />
          <MonthCalendar month={month(1)} stateOf={stateOf} onPick={pick} />
        </div>
      )}
    </Card>
  );
}
