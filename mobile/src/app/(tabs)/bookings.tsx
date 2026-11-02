/** Bookings tab: every booking where the user is the hirer or the creator. */
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { SignInPrompt } from "@/components/SignInPrompt";
import { StatusBadge } from "@/components/StatusBadge";
import { Badge, Button, Card, Chips, Empty, ErrorText, Loading, Screen, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { formatNPR } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import { space } from "@/lib/theme";
import type { Booking, Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const FILTERS = [
  { value: "", label: "All" },
  { value: "requested", label: "Requested" },
  { value: "confirmed", label: "Confirmed" },
  { value: "delivered", label: "Delivered" },
  { value: "completed", label: "Completed" },
];

function BookingList() {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const { data, loading, error, reload } = useApi<Paginated<Booking>>(
    `/api/v1/bookings/${status ? `?status=${status}` : ""}`,
  );
  const bookings = data?.results ?? [];

  return (
    <Screen onRefresh={reload} refreshing={loading && !!data}>
      {(user?.role === "client" || user?.creator_kind === "studio") && (
        <Button title="Price requests" icon="dollar-sign" variant="secondary" onPress={() => router.push("/quotes")} />
      )}
      <Chips options={FILTERS} value={status} onChange={setStatus} />
      <ErrorText message={error} />
      {loading && !data && <Loading />}
      {data && bookings.length === 0 && (
        <Empty icon="calendar" title="No bookings here yet" text="Requests and confirmed shoots appear here." />
      )}
      {bookings.map((booking) => (
        <Pressable key={booking.id} onPress={() => router.push(`/booking/${booking.id}`)} accessibilityRole="button">
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
              <T bold style={{ flexShrink: 1 }}>
                {booking.my_role === "client" ? booking.creator_name : booking.client_name}
              </T>
              <StatusBadge status={booking.status} />
            </View>
            <T variant="small" tone="muted">
              {booking.package_title ?? "Custom request"} · {formatDays(booking.event_dates, booking.event_date)} · {booking.event_district}
            </T>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T bold>
                {formatNPR(booking.agreed_price_npr ?? booking.counter_price_npr ?? booking.offered_price_npr)}
              </T>
              {booking.hired_by_studio && <Badge label="Freelance" tone="info" />}
              {booking.actions.some((a) => a.action !== "cancel") && <Badge label="Your turn" tone="brand" />}
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

export default function BookingsTab() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <BookingList /> : <SignInPrompt what="your bookings" />;
}
