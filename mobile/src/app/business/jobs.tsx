/**
 * Jobs on the phone (D-078): every shoot, from PhotoSathi and outside,
 * with price, received and profit, and a quick form to add an outside
 * job right after the client calls. Confirmed outside jobs block those
 * days for bookings.
 */
import { Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Badge, Button, Card, Chips, ErrorText, Field, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { type Job, JOB_STATUS_LABEL, type JobStatus } from "@/lib/business";
import { formatNPR } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import { space } from "@/lib/theme";
import type { Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const STATUS_OPTIONS = (Object.keys(JOB_STATUS_LABEL) as JobStatus[]).map((value) => ({
  value,
  label: JOB_STATUS_LABEL[value],
}));

function AddJob({ onSaved }: { onSaved: () => void }) {
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [phone, setPhone] = useState("");
  const [dates, setDates] = useState("");
  const [price, setPrice] = useState("");
  const [status, setStatus] = useState<JobStatus>("confirmed");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      await api("/api/v1/business/jobs/", {
        method: "POST",
        body: {
          title,
          client_name: client,
          client_phone: phone,
          status,
          price_npr: price ? Number(price) : null,
          event_dates: dates
            .split(",")
            .map((d) => d.trim())
            .filter(Boolean),
        },
      });
      setTitle("");
      setClient("");
      setPhone("");
      setDates("");
      setPrice("");
      onSaved();
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <T variant="h3">Add an outside job</T>
      <Field label="Job name" value={title} onChangeText={setTitle} maxLength={150} error={errors.title} placeholder="e.g. Sharma wedding" />
      <Field label="Client" value={client} onChangeText={setClient} maxLength={120} error={errors.client_name} />
      <Field label="Client phone" value={phone} onChangeText={setPhone} maxLength={30} keyboardType="phone-pad" />
      <Field
        label="Shoot days"
        hint="YYYY-MM-DD, several separated by commas"
        value={dates}
        onChangeText={setDates}
        keyboardType="numbers-and-punctuation"
        error={errors.event_dates}
      />
      <Field label="Agreed price (NPR)" value={price} onChangeText={setPrice} keyboardType="number-pad" error={errors.price_npr} />
      <Chips options={STATUS_OPTIONS} value={status} onChange={setStatus} />
      <ErrorText message={errors.form} />
      <Button title="Add job" icon="plus" loading={busy} onPress={save} />
    </Card>
  );
}

export default function JobsScreen() {
  const jobs = useApi<Paginated<Job>>("/api/v1/business/jobs/");

  return (
    <Screen onRefresh={jobs.reload} refreshing={jobs.loading}>
      <Stack.Screen options={{ title: "Jobs" }} />
      <AddJob onSaved={jobs.reload} />
      <SectionTitle title="All jobs" />
      <ErrorText message={jobs.error && "We couldn't load your jobs."} />
      {!jobs.data ? (
        jobs.error ? null : <Loading />
      ) : jobs.data.results.length === 0 ? (
        <T tone="muted">No jobs yet. Confirmed PhotoSathi bookings appear here by themselves.</T>
      ) : (
        jobs.data.results.map((job) => (
          <Card key={job.id}>
            <T bold>{job.title}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <Badge label={job.source === "app" ? "PhotoSathi" : "Outside"} tone={job.source === "app" ? "info" : "neutral"} />
              <Badge label={JOB_STATUS_LABEL[job.status]} />
            </View>
            {job.event_dates.length > 0 && (
              <T variant="small" tone="muted">
                {formatDays(job.event_dates)}
              </T>
            )}
            <T variant="small">
              Price {formatNPR(job.money.price)} · received {formatNPR(job.money.received)} · profit{" "}
              {formatNPR(job.money.profit)}
            </T>
          </Card>
        ))
      )}
    </Screen>
  );
}
