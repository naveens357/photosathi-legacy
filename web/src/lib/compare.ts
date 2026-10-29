"use client";
/**
 * The creators a visitor picked to compare (D-035).
 *
 * Kept in the browser (localStorage) because it's a short-lived shopping
 * list, not account data: it works signed out and needs no API. Holds at
 * most two creators; picking a third replaces the oldest pick, so the
 * button never seems to "do nothing" (playbook §14).
 */
import { useSyncExternalStore } from "react";

export interface ComparePick {
  id: number;
  name: string;
  cover: string | null;
}

export const COMPARE_LIMIT = 2;
const KEY = "photosathi-compare";
const EVENT = "photosathi-compare-change";
const EMPTY: ComparePick[] = [];

let cache: { raw: string | null; picks: ComparePick[] } = { raw: null, picks: EMPTY };

function read(): ComparePick[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY; // Storage blocked (private mode): comparing still works per page.
  }
  // Return the same array while storage is unchanged, as
  // useSyncExternalStore requires a stable snapshot.
  if (raw !== cache.raw) {
    let picks: ComparePick[] = EMPTY;
    try {
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) picks = parsed.slice(0, COMPARE_LIMIT);
    } catch {
      picks = EMPTY;
    }
    cache = { raw, picks };
  }
  return cache.picks;
}

function write(picks: ComparePick[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(picks));
  } catch {
    // Ignore: nothing else to do when storage is blocked.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // Other tabs.
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The current picks plus actions to change them. */
export function useCompare() {
  const picks = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    picks,
    has: (id: number) => picks.some((pick) => pick.id === id),
    toggle(pick: ComparePick) {
      const current = read();
      if (current.some((p) => p.id === pick.id)) {
        write(current.filter((p) => p.id !== pick.id));
      } else {
        write([...current, pick].slice(-COMPARE_LIMIT));
      }
    },
    remove: (id: number) => write(read().filter((p) => p.id !== id)),
    clear: () => write([]),
  };
}
