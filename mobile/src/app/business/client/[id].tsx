/**
 * One client on the phone (D-079): private notes and tags, spend, jobs,
 * follow-ups (add one, tick it off), and their quotes and invoices.
 */
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Badge, Button, Card, Chips, ErrorText, Field, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import {
  type ClientDetail,
  DOCUMENT_STATUS_LABEL,
  JOB_STATUS_LABEL,
  TASK_STATUS_LABEL,
  type TaskStatus,
} from "@/lib/business";
import { formatDate, formatNPR } from "@/lib/format";
import { space } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

const STATUS_OPTIONS = (Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((value) => ({
  value,
  label: TASK_STATUS_LABEL[value],
}));

export default function ClientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const client = useApi<ClientDetail>(`/api/v1/business/clients/${id}/`);
  const [notes, setNotes] = useState<string | null>(null);
  const [tags, setTags] = useState<string | null>(null);
  const [followUp, setFollowUp] = useState("");
  const [due, setDue] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!client.data) {
    return client.error ? (
      <Screen>
        <ErrorText message="We couldn't load this client." />
      </Screen>
    ) : (
      <Loading />
    );
  }
  const data = client.data;

  async function save() {
    setErrors({});
    try {
      await api(`/api/v1/business/clients/${id}/`, {
        method: "PATCH",
        body: {
          notes: notes ?? data.notes,
          tags: (tags ?? data.tags.join(", "))
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
      });
      setNotes(null);
      setTags(null);
      client.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  async function addFollowUp() {
    setErrors({});
    try {
      await api("/api/v1/business/tasks/", {
        method: "POST",
        body: { title: followUp, kind: "follow_up", client: data.id, due_date: due || null },
      });
      setFollowUp("");
      setDue("");
      client.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  async function move(taskId: number, status: TaskStatus) {
    await api(`/api/v1/business/tasks/${taskId}/`, { method: "PATCH", body: { status } }).catch(() => {});
    client.reload();
  }

  return (
    <Screen onRefresh={client.reload} refreshing={client.loading}>
      <Stack.Screen options={{ title: data.name }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
        {data.on_photosathi && <Badge label="Booked on PhotoSathi" tone="info" />}
        {data.stats.repeat && <Badge label="Repeat client" tone="success" />}
      </View>
      <T>
        {data.stats.jobs} job{data.stats.jobs === 1 ? "" : "s"} · spent {formatNPR(data.stats.total_spend)} · received{" "}
        {formatNPR(data.stats.received)}
      </T>
      {(data.phone || data.email) && (
        <T variant="small" tone="muted">
          {[data.phone, data.email].filter(Boolean).join(" · ")}
        </T>
      )}

      <Card>
        <Field
          label="Tags"
          hint="Separated by commas, e.g. VIP, referral"
          value={tags ?? data.tags.join(", ")}
          onChangeText={setTags}
          error={errors.tags}
        />
        <Field label="Private notes" value={notes ?? data.notes} onChangeText={setNotes} multiline maxLength={3000} />
        <Button title="Save" icon="save" variant="secondary" onPress={save} />
      </Card>

      <SectionTitle title="Follow-ups" />
      <Card>
        <Field label="New follow-up" placeholder="e.g. Call about the pre-wedding shoot" value={followUp} onChangeText={setFollowUp} maxLength={150} error={errors.title} />
        <Field label="Due (YYYY-MM-DD, optional)" value={due} onChangeText={setDue} keyboardType="numbers-and-punctuation" error={errors.due_date} />
        <ErrorText message={errors.form} />
        <Button title="Add follow-up" icon="plus" onPress={addFollowUp} />
      </Card>
      {data.tasks.map((task) => (
        <Card key={task.id}>
          <T bold>{task.title}</T>
          {task.due_date && (
            <T variant="small" tone="muted">
              Due {formatDate(task.due_date)}
            </T>
          )}
          <Chips options={STATUS_OPTIONS} value={task.status} onChange={(status) => move(task.id, status)} />
        </Card>
      ))}

      <SectionTitle title="Jobs" />
      {data.jobs.length === 0 ? (
        <T tone="muted">No jobs yet.</T>
      ) : (
        data.jobs.map((job) => (
          <Card key={job.id}>
            <T bold>{job.title}</T>
            <T variant="small" tone="muted">
              {JOB_STATUS_LABEL[job.status]} · {formatNPR(job.money.price)}
            </T>
          </Card>
        ))
      )}

      <SectionTitle title="Quotes and invoices" />
      {data.documents.length === 0 ? (
        <T tone="muted">None yet.</T>
      ) : (
        data.documents.map((doc) => (
          <Card key={doc.id}>
            <T bold>
              {doc.number} · {doc.title}
            </T>
            <T variant="small" tone="muted">
              {formatNPR(doc.total)} · {DOCUMENT_STATUS_LABEL[doc.status]}
            </T>
          </Card>
        ))
      )}
    </Screen>
  );
}
