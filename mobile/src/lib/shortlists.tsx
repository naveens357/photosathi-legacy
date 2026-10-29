/**
 * Compare picks (D-035) and saved creators (D-038) for the phone app.
 *
 * Compare picks are a short-lived list kept in memory, like the website's
 * (which keeps them in the browser): at most two, and a third replaces the
 * oldest. Saved creators live on the account (/api/v1/favourites/), so the
 * same shortlist shows on the website and the phone.
 */
import { router } from "expo-router";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { api } from "./api";
import { useAuth } from "./auth";

export interface ComparePick {
  id: number;
  name: string;
}

export const COMPARE_LIMIT = 2;
const NONE: ReadonlySet<number> = new Set();

interface Shortlists {
  picks: ComparePick[];
  togglePick: (pick: ComparePick) => void;
  removePick: (id: number) => void;
  clearPicks: () => void;
  saved: ReadonlySet<number>;
  toggleSaved: (creatorId: number) => Promise<void>;
}

const Context = createContext<Shortlists | null>(null);

export function ShortlistsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [picks, setPicks] = useState<ComparePick[]>([]);
  const [saved, setSaved] = useState<ReadonlySet<number>>(new Set());
  const userId = user?.id ?? null;

  // Load the account's saved creators when someone signs in.
  useEffect(() => {
    if (userId === null) return;
    api<number[]>("/api/v1/favourites/ids/")
      .then((ids) => setSaved(new Set(ids)))
      .catch(() => {});
  }, [userId]);

  const toggleSaved = useCallback(
    async (creatorId: number) => {
      if (userId === null) {
        router.push("/sign-in");
        return;
      }
      const wasSaved = saved.has(creatorId);
      const flip = (set: ReadonlySet<number>, add: boolean) => {
        const next = new Set(set);
        if (add) next.add(creatorId);
        else next.delete(creatorId);
        return next;
      };
      setSaved((current) => flip(current, !wasSaved)); // Show it at once.
      try {
        if (wasSaved) await api(`/api/v1/favourites/${creatorId}/`, { method: "DELETE" });
        else await api("/api/v1/favourites/", { method: "POST", body: { creator: creatorId } });
      } catch {
        setSaved((current) => flip(current, wasSaved)); // Undo on failure.
      }
    },
    [saved, userId],
  );

  const value = useMemo<Shortlists>(
    () => ({
      picks,
      togglePick: (pick) =>
        setPicks((current) =>
          current.some((p) => p.id === pick.id)
            ? current.filter((p) => p.id !== pick.id)
            : [...current, pick].slice(-COMPARE_LIMIT),
        ),
      removePick: (id) => setPicks((current) => current.filter((p) => p.id !== id)),
      clearPicks: () => setPicks([]),
      // Signed out: nothing is saved, whatever was loaded before.
      saved: userId === null ? NONE : saved,
      toggleSaved,
    }),
    [picks, saved, toggleSaved, userId],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useShortlists(): Shortlists {
  const value = useContext(Context);
  if (!value) throw new Error("useShortlists must be used inside ShortlistsProvider");
  return value;
}
