"use client";
/**
 * Saved creators (D-038), shared by every heart button on the page.
 *
 * The list lives on the account (/api/v1/favourites/), so it follows the
 * person to the phone app. This module keeps one copy of the saved ids in
 * memory so all hearts stay in step without each asking the API.
 */
import { useEffect, useSyncExternalStore } from "react";

import { api } from "./api";

let ids: ReadonlySet<number> = new Set();
let loadedFor: number | null = null;
const listeners = new Set<() => void>();
const EMPTY: ReadonlySet<number> = new Set();

function emit(next: ReadonlySet<number>) {
  ids = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Saved ids for the signed-in person (`userId`), plus a toggle. */
export function useFavourites(userId: number | null) {
  useEffect(() => {
    if (userId === null) {
      loadedFor = null;
      emit(EMPTY);
      return;
    }
    if (loadedFor === userId) return;
    loadedFor = userId;
    api<number[]>("/api/v1/favourites/ids/")
      .then((list) => emit(new Set(list)))
      .catch(() => {
        loadedFor = null; // Try again next time a heart appears.
      });
  }, [userId]);

  const saved = useSyncExternalStore(
    subscribe,
    () => ids,
    () => EMPTY,
  );

  return {
    saved,
    /** Save or unsave; the heart updates at once and rolls back on error. */
    async toggle(creatorId: number): Promise<boolean> {
      const wasSaved = ids.has(creatorId);
      const next = new Set(ids);
      if (wasSaved) next.delete(creatorId);
      else next.add(creatorId);
      emit(next);
      try {
        if (wasSaved) await api(`/api/v1/favourites/${creatorId}/`, { method: "DELETE" });
        else await api("/api/v1/favourites/", { method: "POST", body: { creator: creatorId } });
        return true;
      } catch {
        const undo = new Set(ids);
        if (wasSaved) undo.add(creatorId);
        else undo.delete(creatorId);
        emit(undo);
        return false;
      }
    },
  };
}
