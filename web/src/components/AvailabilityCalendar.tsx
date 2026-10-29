"use client";
/**
 * Public availability on a creator's profile (D-037): the next few months
 * with unavailable days struck through, so clients pick a free date before
 * requesting. The API also refuses unavailable dates, so this is a guide,
 * not the rule.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";

import { MonthCalendar } from "./MonthCalendar";

// The API shows up to 120 days ahead; that covers this month and three more.
const MONTHS_AHEAD = 3;

export function AvailabilityCalendar({ creatorId }: { creatorId: number }) {
  const [unavailable, setUnavailable] = useState<Set<string> | null>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    api<{ unavailable: string[] }>(`/api/v1/creators/${creatorId}/availability/?days=120`)
      .then((data) => setUnavailable(new Set(data.unavailable)))
      .catch(() => setUnavailable(new Set()));
  }, [creatorId]);

  const now = new Date();
  const month = (extra: number) => new Date(now.getFullYear(), now.getMonth() + offset + extra, 1);
  const stateOf = (iso: string) => (unavailable?.has(iso) ? "unavailable" : "free");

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
          <MonthCalendar month={month(0)} stateOf={stateOf} />
          <div className="hidden sm:block">
            <MonthCalendar month={month(1)} stateOf={stateOf} />
          </div>
        </div>
      )}
    </div>
  );
}
