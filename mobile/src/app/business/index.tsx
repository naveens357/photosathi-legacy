/**
 * Business manager on the phone (D-078): this month's money, what's
 * coming up and what needs attention, with links to jobs, clients,
 * quotes and invoices (D-079), tasks, money and stock. Team pay and
 * reports are on the website.
 */
import { router, Stack } from "expo-router";
import { View } from "react-native";

import { Button, Card, ErrorText, Loading, Screen, SectionTitle, T } from "@/components/ui";
import type { BusinessSummary } from "@/lib/business";
import { formatNPR } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import { space, usePalette } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

function Figure({ label, value, tone }: { label: string; value: number; tone?: boolean }) {
  const c = usePalette();
  return (
    <Card style={{ flex: 1, minWidth: 140 }}>
      <T variant="small" tone="muted">
        {label}
      </T>
      <T variant="h3" style={tone ? { color: value >= 0 ? c.successText : c.dangerText } : undefined}>
        {value < 0 ? `− ${formatNPR(-value)}` : formatNPR(value)}
      </T>
    </Card>
  );
}

export default function BusinessHome() {
  const summary = useApi<BusinessSummary>("/api/v1/business/summary/");
  const data = summary.data;

  return (
    <Screen onRefresh={summary.reload} refreshing={summary.loading}>
      <Stack.Screen options={{ title: "Business manager" }} />
      <ErrorText message={summary.error && "We couldn't load your business. Pull down to try again."} />
      {!data ? (
        summary.error ? null : <Loading />
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
            <Figure label="In this month" value={data.this_month.income} />
            <Figure label="Out this month" value={data.this_month.expense} />
            <Figure label="Profit this month" value={data.this_month.profit} tone />
            <Figure label={`Profit in ${data.year.year}`} value={data.year.profit} tone />
          </View>
          <Card>
            <T bold>Needs attention</T>
            <T variant="small">
              {data.tasks_overdue} overdue of {data.tasks_open} open tasks
            </T>
            <T variant="small">
              {data.low_stock.length
                ? `Low stock: ${data.low_stock.map((s) => `${s.name} (${s.quantity})`).join(", ")}`
                : "Stock levels are fine"}
            </T>
            {data.staff_owed > 0 && <T variant="small">{formatNPR(data.staff_owed)} owed to freelancers</T>}
          </Card>
          <SectionTitle title="Coming up" />
          {data.upcoming_jobs.length === 0 ? (
            <T tone="muted">No upcoming shoots.</T>
          ) : (
            data.upcoming_jobs.map((job) => (
              <Card key={job.id}>
                <T bold>{job.title}</T>
                <T variant="small" tone="muted">
                  {formatDays([job.date])}
                </T>
              </Card>
            ))
          )}
        </>
      )}
      <View style={{ gap: space.sm }}>
        <Button title="Jobs" icon="briefcase" variant="secondary" onPress={() => router.push("/business/jobs")} />
        <Button title="Clients" icon="users" variant="secondary" onPress={() => router.push("/business/clients")} />
        <Button
          title="Quotes and invoices"
          icon="file-text"
          variant="secondary"
          onPress={() => router.push("/business/invoices")}
        />
        <Button title="Tasks" icon="check-square" variant="secondary" onPress={() => router.push("/business/tasks")} />
        <Button title="Money" icon="dollar-sign" variant="secondary" onPress={() => router.push("/business/money")} />
        <Button title="Stock" icon="package" variant="secondary" onPress={() => router.push("/business/stock")} />
      </View>
      <T variant="small" tone="muted">
        Team pay, payroll and yearly reports are on the PhotoSathi website.
      </T>
    </Screen>
  );
}
