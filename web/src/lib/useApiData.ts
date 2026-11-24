"use client";
/**
 * Load one API path and reload it on demand. Shared by any page that
 * reads one thing from the API (first written for the business manager,
 * D-078). Errors become a sentence the page can show.
 */
import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/api";

export function useApiData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api<T>(path));
      setError(null);
    } catch {
      setError("We couldn't load this. Check your connection and try again.");
    }
  }, [path]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, reload, setData };
}
