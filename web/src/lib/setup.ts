"use client";
/**
 * Profile setup state for professionals (D-045): whether the signed-in
 * creator is listed yet, and which steps are left. Shared by the
 * redirect that keeps unfinished professionals on My studio and by the
 * checklist shown there.
 */
import { useCallback, useEffect, useState } from "react";

import { api } from "./api";

export interface SetupStep {
  key: "email" | "name" | "bio" | "district" | "shoot_types" | "package" | "portfolio" | "audience";
  label: string;
}

export interface SetupState {
  listed: boolean;
  /** Whether the influencer step applies (D-073). */
  influencer?: boolean;
  missing: SetupStep[];
}

/**
 * Load the checklist for a creator. `refreshKey` reloads it (for example
 * on every page change); `pollMs` re-checks while steps are left, so the
 * list ticks off as the person saves on other tabs.
 */
export function useSetup(enabled: boolean, refreshKey?: unknown, pollMs?: number) {
  const [state, setState] = useState<SetupState | null>(null);

  const reload = useCallback(() => {
    if (!enabled) return;
    api<SetupState>("/api/v1/creators/me/setup/")
      .then(setState)
      .catch(() => {});
  }, [enabled]);

  useEffect(reload, [reload, refreshKey]);

  useEffect(() => {
    if (!enabled || !pollMs || state?.listed) return;
    const timer = setInterval(reload, pollMs);
    return () => clearInterval(timer);
  }, [enabled, pollMs, reload, state?.listed]);

  return { setup: enabled ? state : null, reload };
}
