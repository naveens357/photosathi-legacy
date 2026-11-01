"use client";
/**
 * Unsent drafts kept in this browser (D-065), so a booking request, a
 * price request or a review half-typed before a lost connection, a
 * closed tab or a sign-in isn't lost.
 *
 * Drafts live only in this browser's storage, never on the server, and
 * only for text the person typed themselves. Storage can be missing or
 * blocked (private windows), so every read and write is allowed to fail
 * quietly: the form still works, it just doesn't remember.
 */
import { useEffect, useRef } from "react";

const PREFIX = "photosathi:draft:";

/** Forget a draft, e.g. after the form was sent. */
export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Storage unavailable: nothing was saved either.
  }
}

/**
 * Keep `value` saved under `key` while the form is open, and hand any
 * earlier draft to `restore` once, when the form first shows.
 *
 * @param key one draft per form and target, e.g. `booking:27`.
 * @param value everything typed so far.
 * @param restore puts a saved draft back into the form's state.
 */
export function useDraft<T extends object>(
  key: string,
  value: T,
  restore: (saved: T) => void,
): void {
  const restored = useRef(false);
  const restoreRef = useRef(restore);
  restoreRef.current = restore;

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const saved = localStorage.getItem(PREFIX + key);
      if (saved) restoreRef.current(JSON.parse(saved) as T);
    } catch {
      // Unreadable or blocked storage: start empty.
    }
  }, [key]);

  useEffect(() => {
    if (!restored.current) return;
    const timer = setTimeout(() => {
      try {
        const empty = Object.values(value).every((v) => v === "" || v === null);
        if (empty) localStorage.removeItem(PREFIX + key);
        else localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch {
        // Storage full or blocked: the form still works without it.
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [key, value]);
}
