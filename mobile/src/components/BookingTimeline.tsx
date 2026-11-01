/**
 * Where a booking is, as a row of steps (D-064), the app version of the
 * website's BookingTimeline: Requested, Confirmed, Delivered, Completed.
 * Done steps are ticked, the current one is outlined, and a declined or
 * cancelled booking shows where it stopped. Each step's state is read
 * aloud, so colour is never the only signal.
 */
import { Feather } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { fonts, usePalette } from "@/lib/theme";
import type { BookingStatus } from "@/lib/types";

const STEPS = ["Requested", "Confirmed", "Delivered", "Completed"];

/** The last main-path step each status has reached (0 = requested). */
const REACHED: Record<BookingStatus, number> = {
  requested: 0,
  countered: 0,
  declined: 0,
  cancelled: 0,
  confirmed: 1,
  delivered: 2,
  completed: 3,
};

type StepState = "done" | "current" | "stopped" | "todo";

export function BookingTimeline({ status, confirmedAt }: { status: BookingStatus; confirmedAt?: string | null }) {
  const c = usePalette();
  const stopped = status === "declined" || status === "cancelled";
  const reached = status === "cancelled" && confirmedAt ? 1 : REACHED[status];

  function stateOf(i: number): StepState {
    if (stopped) return i <= reached ? "done" : i === reached + 1 ? "stopped" : "todo";
    if (status === "completed" || i < reached) return "done";
    return i === reached ? "current" : "todo";
  }

  return (
    <View style={{ flexDirection: "row" }} accessibilityLabel="Booking progress">
      {STEPS.map((step, i) => {
        const state = stateOf(i);
        const label =
          state === "stopped"
            ? status === "declined"
              ? "Declined"
              : "Cancelled"
            : i === 0 && status === "countered"
              ? "New price"
              : step;
        const ring =
          state === "stopped" ? c.dangerText : state === "done" || state === "current" ? c.brand : c.line;
        const fill = state === "done" ? c.brand : state === "stopped" ? c.dangerBg : c.surface;
        const fg = state === "done" ? c.onBrand : state === "stopped" ? c.dangerText : state === "current" ? c.brandText : c.muted;
        return (
          <View
            key={step}
            style={{ flex: 1, alignItems: "center", gap: 4 }}
            accessible
            accessibilityLabel={`${label}: ${{ done: "done", current: "now", stopped: "stopped here", todo: "not yet" }[state]}`}
          >
            <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "stretch" }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? "transparent" : i <= reached || state === "stopped" ? c.brand : c.line }} />
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  borderWidth: 2,
                  borderColor: ring,
                  backgroundColor: fill,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {state === "done" ? (
                  <Feather name="check" size={14} color={fg} />
                ) : state === "stopped" ? (
                  <Feather name="x" size={14} color={fg} />
                ) : (
                  <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: fg }}>{i + 1}</Text>
                )}
              </View>
              <View
                style={{
                  flex: 1,
                  height: 2,
                  backgroundColor:
                    i === STEPS.length - 1 ? "transparent" : i < reached || (stopped && i === reached) ? c.brand : c.line,
                }}
              />
            </View>
            <Text style={{ fontFamily: state === "todo" ? fonts.medium : fonts.bold, fontSize: 11, color: state === "todo" ? c.muted : c.ink }}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
