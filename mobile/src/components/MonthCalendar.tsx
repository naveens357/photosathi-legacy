/**
 * One month as a calendar grid (D-037), the phone version of the website's
 * MonthCalendar. Weeks start on Sunday, as on Nepali calendars. Taken days
 * are greyed and struck through, and each day reads its state aloud for
 * screen readers, so colour is never the only signal. Each day also shows
 * its Bikram Sambat date, and the heading names the BS months (D-061).
 */
import { Pressable, Text, View } from "react-native";

import { bsDay, bsMonthSpan } from "@/lib/nepaliDate";
import { fonts, radius, usePalette } from "@/lib/theme";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/** "2026-11-05" for a local date, without time-zone shifts. */
export function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export type DayState = "free" | "unavailable" | "busy" | "booked" | "selected";

const LABEL: Record<DayState, string> = {
  free: "available",
  unavailable: "unavailable",
  busy: "marked busy",
  booked: "confirmed booking",
  selected: "picked",
};

export function MonthCalendar({
  month,
  stateOf,
  onPick,
}: {
  month: Date;
  stateOf: (iso: string) => DayState;
  /** When given, future days can be tapped (the creator's editor). */
  onPick?: (iso: string, state: DayState) => void;
}) {
  const c = usePalette();
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = isoDay(new Date());
  const cells: (number | null)[] = [
    ...Array.from({ length: first.getDay() }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const look: Record<DayState, { bg: string; fg: string }> = {
    free: { bg: c.surface, fg: c.ink },
    unavailable: { bg: c.sunken, fg: c.muted },
    busy: { bg: c.brand, fg: c.onBrand },
    booked: { bg: c.line, fg: c.ink },
    // D-068: a day picked for a booking or a "Who's free" search.
    selected: { bg: c.brand, fg: c.onBrand },
  };

  return (
    <View style={{ gap: 6 }}>
      <View>
        <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.ink }}>
          {first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
        </Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.muted }}>
          {bsMonthSpan(first, new Date(first.getFullYear(), first.getMonth(), daysInMonth))}
        </Text>
      </View>
      <View style={{ flexDirection: "row" }}>
        {WEEKDAYS.map((day, i) => (
          <Text
            key={i}
            importantForAccessibility="no"
            style={{ flex: 1, textAlign: "center", fontSize: 12, color: c.muted, fontFamily: fonts.semibold }}
          >
            {day}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((day, index) => {
          if (day === null) return <View key={`b${index}`} style={{ width: `${100 / 7}%`, height: 46 }} />;
          const date = new Date(first.getFullYear(), first.getMonth(), day);
          const iso = isoDay(date);
          const past = iso < today;
          const state = past ? "free" : stateOf(iso);
          const taken = state === "unavailable" || state === "booked";
          const tappable = !!onPick && !past && state !== "booked" && state !== "unavailable";
          const label = `${date.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}: ${
            past ? "past" : LABEL[state]
          }`;
          return (
            <View key={iso} style={{ width: `${100 / 7}%`, height: 46, padding: 2 }}>
              <Pressable
                disabled={!tappable}
                onPress={() => onPick?.(iso, state)}
                accessibilityRole={tappable ? "button" : "text"}
                accessibilityLabel={label}
                accessibilityState={tappable ? { selected: state === "busy" || state === "selected" } : undefined}
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radius.sm,
                  backgroundColor: past ? "transparent" : look[state].bg,
                  borderWidth: tappable ? 1 : 0,
                  borderColor: c.line,
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.medium,
                    fontSize: 14,
                    color: past ? c.lineStrong : look[state].fg,
                    textDecorationLine: taken && !past ? "line-through" : "none",
                  }}
                >
                  {day}
                </Text>
                <Text
                  importantForAccessibility="no"
                  style={{ fontSize: 10, lineHeight: 12, color: past ? c.lineStrong : look[state].fg, opacity: 0.7 }}
                >
                  {bsDay(date) ?? ""}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
