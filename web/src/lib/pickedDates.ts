"use client";
/**
 * The shoot days a client has picked on one creator's profile (D-068),
 * shared by the profile's availability calendar and the booking form, so
 * tapping days in either place shows in both. Kept in memory for the
 * open page only; a half-finished booking form also keeps its own draft
 * (D-065).
 */
import { useCallback, useSyncExternalStore } from "react";

/** The most days one booking can cover; the API refuses more. */
export const MAX_BOOKING_DAYS = 14;

const picked = new Map<number, string[]>();
const listeners = new Set<() => void>();
const EMPTY: string[] = [];

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Replace the picked days for a creator (sorted, no repeats, capped). */
export function setPickedDates(creatorId: number, days: string[]) {
  picked.set(creatorId, [...new Set(days)].sort().slice(0, MAX_BOOKING_DAYS));
  notify();
}

/**
 * The picked days for `creatorId` and a function to change them.
 *
 * @returns [days in YYYY-MM-DD order, set, toggle one day]
 */
export function usePickedDates(creatorId: number) {
  const days = useSyncExternalStore(
    subscribe,
    () => picked.get(creatorId) ?? EMPTY,
    () => EMPTY,
  );
  const set = useCallback((next: string[]) => setPickedDates(creatorId, next), [creatorId]);
  const toggle = useCallback(
    (iso: string) => {
      const current = picked.get(creatorId) ?? [];
      setPickedDates(
        creatorId,
        current.includes(iso) ? current.filter((d) => d !== iso) : [...current, iso],
      );
    },
    [creatorId],
  );
  return [days, set, toggle] as const;
}

/** Ask the profile to open its booking form (fired by the calendar). */
export const OPEN_BOOKING_EVENT = "photosathi:open-booking";
