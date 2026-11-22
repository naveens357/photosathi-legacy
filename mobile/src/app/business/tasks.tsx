/**
 * Tasks on the phone (D-078): tasks studios gave me ("My tasks"), and my
 * own business's tasks, with a quick way to add one and move it along.
 */
import { Stack } from "expo-router";
import { useState } from "react";

import { Button, Card, Chips, ErrorText, Field, Screen, SectionTitle, T } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { type MyTask, type Task, TASK_STATUS_LABEL, type TaskStatus } from "@/lib/business";
import { formatDate } from "@/lib/format";
import type { Paginated } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const STATUS_OPTIONS = (Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((value) => ({
  value,
  label: TASK_STATUS_LABEL[value],
}));

function TaskCard({
  title,
  lines,
  status,
  onMove,
}: {
  title: string;
  lines: (string | null | undefined | false)[];
  status: TaskStatus;
  onMove: (status: TaskStatus) => void;
}) {
  return (
    <Card>
      <T bold>{title}</T>
      <T variant="small" tone="muted">
        {lines.filter(Boolean).join(" · ")}
      </T>
      <Chips options={STATUS_OPTIONS} value={status} onChange={onMove} />
    </Card>
  );
}

export default function TasksScreen() {
  const mine = useApi<MyTask[]>("/api/v1/business/my-tasks/");
  const own = useApi<Paginated<Task>>("/api/v1/business/tasks/");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function add() {
    setErrors({});
    try {
      await api("/api/v1/business/tasks/", { method: "POST", body: { title, due_date: due || null } });
      setTitle("");
      setDue("");
      own.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  async function move(path: string, status: TaskStatus, reload: () => void) {
    await api(path, { method: "PATCH", body: { status } }).catch(() => {});
    reload();
  }

  return (
    <Screen
      onRefresh={() => {
        mine.reload();
        own.reload();
      }}
      refreshing={mine.loading || own.loading}
    >
      <Stack.Screen options={{ title: "Tasks" }} />
      {(mine.data ?? []).length > 0 && (
        <>
          <SectionTitle title="Given to me by studios" />
          {mine.data!.map((task) => (
            <TaskCard
              key={task.id}
              title={task.title}
              lines={[task.studio, task.job_title, task.due_date && `Due ${formatDate(task.due_date)}`]}
              status={task.status}
              onMove={(status) => move(`/api/v1/business/my-tasks/${task.id}/`, status, mine.reload)}
            />
          ))}
        </>
      )}
      <SectionTitle title="My business" />
      <Card>
        <Field label="New task" value={title} onChangeText={setTitle} maxLength={150} error={errors.title} />
        <Field
          label="Due (YYYY-MM-DD, optional)"
          value={due}
          onChangeText={setDue}
          keyboardType="numbers-and-punctuation"
          error={errors.due_date}
        />
        <ErrorText message={errors.form} />
        <Button title="Add task" icon="plus" onPress={add} />
      </Card>
      {(own.data?.results ?? []).map((task) => (
        <TaskCard
          key={task.id}
          title={`${task.kind === "deliverable" ? "Deliverable: " : task.kind === "follow_up" ? "Follow-up: " : ""}${task.title}`}
          lines={[
            task.client_name,
            task.job_title,
            task.assignee_name ? `For ${task.assignee_name}` : "For you",
            task.due_date && `Due ${formatDate(task.due_date)}`,
          ]}
          status={task.status}
          onMove={(status) => move(`/api/v1/business/tasks/${task.id}/`, status, own.reload)}
        />
      ))}
      {own.data && own.data.results.length === 0 && <T tone="muted">No tasks yet.</T>}
    </Screen>
  );
}
