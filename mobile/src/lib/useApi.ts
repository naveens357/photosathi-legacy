/**
 * `useApi(path)`: load JSON from the API with loading/error state and a
 * reload function. Reloads when the screen comes back into focus, so a
 * list is fresh after editing something on another screen.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { api, ApiError } from "./api";

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    setError(null);
    try {
      setData(await api<T>(path));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "We couldn't load this. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [path]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { data, error, loading, reload, setData };
}
