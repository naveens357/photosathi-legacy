/**
 * Insights tab (D-027): the same figures as the website's dashboard, as
 * phone-sized cards. Monthly money is shown as labelled bars with the
 * exact numbers next to them, so nothing depends on colour alone.
 */
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { SignInPrompt } from "@/components/SignInPrompt";
import { Alert, Badge, Card, ErrorText, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { formatNPR } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import { radius, space, usePalette } from "@/lib/theme";
import type { Insights } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card style={{ flexBasis: "47%", flexGrow: 1 }}>
      <T variant="small" tone="muted">
        {label}
      </T>
      <T variant="h3">{value}</T>
      {note ? (
        <T variant="caption" tone="muted">
          {note}
        </T>
      ) : null}
    </Card>
  );
}

function monthName(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short" });
}

function Dashboard() {
  const { user } = useAuth();
  const c = usePalette();
  const { data, loading, error } = useApi<Insights>("/api/v1/insights/");
  if (loading && !data) return <Loading label="Adding up your numbers…" />;
  if (!data) return <Screen><ErrorText message={error} /></Screen>;
  const p = data.provider;
  const h = data.hirer;
  const top = p ? Math.max(1, ...p.monthly.flatMap((m) => [m.booked, m.received])) : 1;

  return (
    <Screen>
      <T tone="muted">
        Your bookings and payment records added up. Payments happen outside PhotoSathi, so figures are as complete as
        your records.
      </T>
      {data.awaiting_confirmation > 0 && (
        <Alert tone="warning">{data.awaiting_confirmation} payment record(s) need your confirmation on the booking.</Alert>
      )}
      {p && (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
            <Stat label="Booked" value={formatNPR(p.booked_total)} note={`${p.bookings_won} confirmed jobs`} />
            <Stat label="Received" value={formatNPR(p.received_total)} />
            <Stat label="Owed to you" value={formatNPR(p.outstanding_total)} />
            <Stat
              label="Average job"
              value={p.average_booking !== null ? formatNPR(p.average_booking) : "-"}
              note={p.acceptance_rate !== null ? `You accept ${p.acceptance_rate}%` : undefined}
            />
          </View>
          <Card>
            <SectionTitle title="By month" />
            <View style={{ flexDirection: "row", gap: space.md }}>
              <Badge label="Booked" tone="brand" />
              <Badge label="Received" tone="warning" />
            </View>
            {p.monthly.map((m) => (
              <View key={m.month} style={{ gap: 2 }} accessibilityLabel={`${monthName(m.month)}: booked ${formatNPR(m.booked)}, received ${formatNPR(m.received)}`}>
                <T variant="caption" tone="muted">
                  {monthName(m.month)} · {formatNPR(m.booked)} / {formatNPR(m.received)}
                </T>
                <View style={{ height: 6, width: `${(m.booked / top) * 100}%`, backgroundColor: c.brand, borderRadius: radius.sm }} />
                <View style={{ height: 6, width: `${(m.received / top) * 100}%`, backgroundColor: c.accent, borderRadius: radius.sm }} />
              </View>
            ))}
          </Card>
          <Card>
            <SectionTitle title="Owed to you" />
            {p.receivables.length === 0 ? (
              <T tone="muted">Every job is paid in full.</T>
            ) : (
              p.receivables.map((r) => (
                <Pressable key={r.booking} onPress={() => router.push(`/booking/${r.booking}`)}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: space.sm }}>
                    <T bold>{r.client}</T>
                    <T>{formatNPR(r.balance)}</T>
                  </View>
                  {r.overdue && <Badge label="Delivered, not fully paid" tone="warning" />}
                </Pressable>
              ))
            )}
          </Card>
          <Card>
            <SectionTitle title="Coming up" />
            {p.upcoming.length === 0 ? (
              <T tone="muted">No confirmed shoots in the next 60 days.</T>
            ) : (
              p.upcoming.map((u) => (
                <Pressable key={u.booking} onPress={() => router.push(`/booking/${u.booking}`)} style={{ paddingVertical: space.sm }}>
                  <T bold>{formatDays(u.event_dates, u.event_date)}</T>
                  <T variant="small" tone="muted">
                    {u.client} · {u.location}
                  </T>
                </Pressable>
              ))
            )}
          </Card>
          {user?.creator_kind === "studio" && p.jobs.length > 0 && (
            <Card>
              <SectionTitle title="Job margins after crew" />
              {p.jobs.map((j) => (
                <View key={j.booking} style={{ paddingVertical: space.sm }}>
                  <T bold>{j.client}</T>
                  <T variant="small" tone="muted">
                    Income {formatNPR(j.income)} − crew {formatNPR(j.crew_cost)} = {formatNPR(j.margin)}
                    {j.margin_percent !== null ? ` (${j.margin_percent}%)` : ""}
                  </T>
                </View>
              ))}
            </Card>
          )}
          {data.benchmarks.length > 0 && (
            <Card>
              <SectionTitle title="Price check" />
              {data.benchmarks.map((b) => (
                <T key={b.package} variant="small">
                  {b.package}: you {formatNPR(b.your_price)}, median {formatNPR(b.median_price)} ({b.sample_size} similar)
                </T>
              ))}
            </Card>
          )}
        </>
      )}
      <Card>
        <SectionTitle title={p ? "Money you pay out" : "Your spending"} />
        <T>
          Agreed {formatNPR(h.committed_total)} · paid {formatNPR(h.paid_total)} · still to pay {formatNPR(h.owed_total)}
        </T>
        {h.payables.map((r) => (
          <Pressable key={r.booking} onPress={() => router.push(`/booking/${r.booking}`)} style={{ paddingVertical: space.sm }}>
            <T bold>
              {r.creator}
              {r.is_crew ? " (crew)" : ""}
            </T>
            <T variant="small" tone="muted">
              {formatNPR(r.balance)} left · {formatDays(r.event_dates, r.event_date)}
            </T>
          </Pressable>
        ))}
      </Card>
      <T variant="small" tone="muted">
        The CSV export of all payments is on the website&apos;s Insights page.
      </T>
    </Screen>
  );
}

export default function InsightsTab() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <Dashboard /> : <SignInPrompt what="your insights" />;
}
