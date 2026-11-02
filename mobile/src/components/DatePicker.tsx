/**
 * Pick one or more shoot days on a calendar (D-068), the app version of
 * the website's DatePicker: the creator's taken days are crossed out and
 * can't be picked, and picked days are listed in AD and Bikram Sambat
 * (D-061), each removable with a tap.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";

import { formatDate } from "@/lib/format";
import { formatBS } from "@/lib/nepaliDate";
import { radius, space, usePalette } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

import { type DayState, isoDay, MonthCalendar } from "./MonthCalendar";
import { Button, T } from "./ui";

export function DatePicker({
  value,
  onToggle,
  onClear,
  creatorId,
  max,
}: {
  value: string[];
  onToggle: (iso: string) => void;
  onClear?: () => void;
  /** Whose taken days to cross out; none for "Who's free". */
  creatorId?: number;
  max?: number;
}) {
  const c = usePalette();
  const [offset, setOffset] = useState(0);
  const availability = useApi<{ unavailable: string[] }>(
    creatorId ? `/api/v1/creators/${creatorId}/availability/?days=120` : null,
  );
  const taken = new Set(availability.data?.unavailable ?? []);
  const today = isoDay(new Date());
  const full = max !== undefined && value.length >= max;
  const now = new Date();
  const stateOf = (iso: string): DayState =>
    value.includes(iso) ? "selected" : iso <= today || taken.has(iso) || full ? "unavailable" : "free";

  return (
    <View style={{ gap: space.sm }}>
      <MonthCalendar month={new Date(now.getFullYear(), now.getMonth() + offset, 1)} stateOf={stateOf} onPick={(iso) => onToggle(iso)} />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button title="Earlier" variant="secondary" icon="chevron-left" disabled={offset === 0} onPress={() => setOffset((o) => o - 1)} style={{ flex: 1 }} />
        <Button title="Later" variant="secondary" icon="chevron-right" disabled={offset >= 3} onPress={() => setOffset((o) => o + 1)} style={{ flex: 1 }} />
      </View>
      {value.length === 0 ? (
        <T variant="small" tone="muted">
          Tap one day, or several for a longer job{max ? ` (up to ${max})` : ""}.
        </T>
      ) : (
        <View style={{ gap: space.xs }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {value.map((iso) => (
              <Pressable
                key={iso}
                onPress={() => onToggle(iso)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${formatDate(iso)}`}
                style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: c.brand, backgroundColor: c.brandSoft, paddingHorizontal: 10, paddingVertical: 4 }}
              >
                <T variant="small" tone="brand">
                  {formatDate(iso)} ({formatBS(iso)}) ✕
                </T>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <T variant="small" tone="muted">
              {value.length} day{value.length === 1 ? "" : "s"} picked
            </T>
            {onClear ? (
              <Pressable onPress={onClear} accessibilityRole="button" hitSlop={8}>
                <T variant="small" tone="brand">
                  Clear
                </T>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}
