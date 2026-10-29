/**
 * Availability (D-037): tap a day to mark it busy or free it again. Days
 * with a confirmed booking are shown and locked. Clients can't request
 * any of these days; the API enforces it.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { type DayState, MonthCalendar } from "@/components/MonthCalendar";
import { Button, Card, ErrorText, Loading, Screen, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { space } from "@/lib/theme";
import type { CreatorProfile } from "@/lib/types";

interface BusyDate {
  id: number;
  date: string;
}

const MONTHS_AHEAD = 4;

export default function AvailabilityScreen() {
  const [creatorId, setCreatorId] = useState<number | null>(null);
  const [busy, setBusy] = useState<BusyDate[] | null>(null);
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const me = await api<CreatorProfile>("/api/v1/creators/me/");
      setCreatorId(me.id);
      const [own, view] = await Promise.all([
        api<BusyDate[]>("/api/v1/creators/me/busy-dates/"),
        api<{ unavailable: string[] }>(`/api/v1/creators/${me.id}/availability/?days=120`),
      ]);
      setBusy(own);
      setUnavailable(new Set(view.unavailable));
    } catch {
      setError("We couldn't load your calendar. Pull back and try again.");
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (busy === null || creatorId === null) {
    return error ? (
      <Screen>
        <ErrorText message={error} />
      </Screen>
    ) : (
      <Loading />
    );
  }

  const byDay = new Map(busy.map((d) => [d.date, d]));
  const stateOf = (iso: string): DayState =>
    byDay.has(iso) ? "busy" : unavailable.has(iso) ? "booked" : "free";

  async function pick(iso: string, state: DayState) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (state === "busy") {
        await api(`/api/v1/creators/me/busy-dates/${byDay.get(iso)!.id}/`, { method: "DELETE" });
      } else {
        await api("/api/v1/creators/me/busy-dates/", { method: "POST", body: { date: iso } });
      }
      await load();
    } catch (err) {
      const errors = fieldErrors(err);
      setError(errors.date ?? errors.form ?? "That didn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);

  return (
    <Screen>
      <T tone="muted">
        Tap a day to mark it busy, and tap again to free it. Clients see these days as unavailable
        and can&apos;t request them. Days with a confirmed booking are crossed out automatically.
      </T>
      <ErrorText message={error} />
      <Card style={{ opacity: saving ? 0.6 : 1 }}>
        <MonthCalendar month={month} stateOf={stateOf} onPick={pick} />
      </Card>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button
          title="Earlier"
          icon="chevron-left"
          variant="secondary"
          disabled={offset === 0}
          onPress={() => setOffset((o) => o - 1)}
          style={{ flex: 1 }}
        />
        <Button
          title="Later"
          icon="chevron-right"
          variant="secondary"
          disabled={offset >= MONTHS_AHEAD - 1}
          onPress={() => setOffset((o) => o + 1)}
          style={{ flex: 1 }}
        />
      </View>
    </Screen>
  );
}
