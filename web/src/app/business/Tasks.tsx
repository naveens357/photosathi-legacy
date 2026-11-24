"use client";
/**
 * Tasks and deliverables (D-078): what needs doing, for which job, by whom
 * and by when. Team members on PhotoSathi see the ones given to them on
 * their "My tasks" page.
 */
import { ListChecks, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";

import { Button, EmptyState, ErrorText, Field, Input, Loading, Select } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { type Job, type Task, TASK_STATUS_LABEL, type TaskStatus } from "@/lib/business";
import { formatDate, todayISO } from "@/lib/format";
import type { Paginated } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { TaskStatusBadge } from "./bits";

export interface TeamOption {
  member_id: number;
  name: string;
}

/** Add a task; `jobId` fixes the job (on a job's page). */
export function TaskForm({
  jobId,
  clientId,
  jobs,
  team,
  onSaved,
}: {
  jobId?: number;
  /** D-079: a follow-up about this client (on the client's page). */
  clientId?: number;
  jobs?: Job[];
  team: TeamOption[];
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Task["kind"]>(clientId ? "follow_up" : "task");
  const [job, setJob] = useState(jobId ? String(jobId) : "");
  const [assignee, setAssignee] = useState("");
  const [due, setDue] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/v1/business/tasks/", {
        method: "POST",
        body: {
          title,
          kind,
          job: job ? Number(job) : null,
          client: clientId ?? null,
          assignee: assignee ? Number(assignee) : null,
          due_date: due || null,
        },
      });
      setTitle("");
      setDue("");
      onSaved();
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
    >
      <Field label="What needs doing" error={errors.title}>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={150}
          placeholder="e.g. Design 40-page album"
        />
      </Field>
      <Field label="Type">
        <Select value={kind} onChange={(e) => setKind(e.target.value as Task["kind"])}>
          <option value="task">Task</option>
          <option value="deliverable">Deliverable for the client</option>
          <option value="follow_up">Follow-up with a client</option>
        </Select>
      </Field>
      {!jobId && (
        <Field label="Job" error={errors.job}>
          <Select value={job} onChange={(e) => setJob(e.target.value)}>
            <option value="">No job</option>
            {(jobs ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="For" error={errors.assignee}>
        <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">Me</option>
          {team.map((m) => (
            <option key={m.member_id} value={m.member_id}>
              {m.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Due" error={errors.due_date}>
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      <Button type="submit" icon={Plus} loading={busy}>
        Add
      </Button>
      <div className="sm:col-span-2 lg:col-span-6">
        <ErrorText message={errors.form} />
      </div>
    </form>
  );
}

/** A list of tasks with a status picker on each. */
export function TaskList({ tasks, onChanged }: { tasks: Task[]; onChanged: () => void }) {
  const today = todayISO();

  async function move(task: Task, status: TaskStatus) {
    await api(`/api/v1/business/tasks/${task.id}/`, { method: "PATCH", body: { status } }).catch(
      () => {},
    );
    onChanged();
  }

  async function remove(task: Task) {
    await api(`/api/v1/business/tasks/${task.id}/`, { method: "DELETE" }).catch(() => {});
    onChanged();
  }

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        title="Nothing to do"
        text="Add tasks and deliverables above."
      />
    );
  }
  return (
    <ul className="divide-y divide-line rounded-md border border-line">
      {tasks.map((task) => {
        const late = task.status !== "done" && task.due_date && task.due_date < today;
        return (
          <li key={task.id} className="flex flex-wrap items-center gap-3 p-3">
            <span className="min-w-0 flex-1">
              <span
                className={`type-body block font-semibold ${task.status === "done" ? "text-muted line-through" : ""}`}
              >
                {task.kind !== "task" && (
                  <span className="text-brand-text">
                    {task.kind === "deliverable" ? "Deliverable" : "Follow-up"} ·{" "}
                  </span>
                )}
                {task.title}
              </span>
              <span className={`type-body-sm block ${late ? "text-danger-text" : "text-muted"}`}>
                {[
                  task.client_name,
                  task.job_title,
                  task.assignee_name ? `For ${task.assignee_name}` : "For you",
                  task.due_date && `${late ? "Overdue: " : "Due "}${formatDate(task.due_date)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <TaskStatusBadge status={task.status} />
            <Select
              aria-label={`Status of ${task.title}`}
              className="w-auto"
              value={task.status}
              onChange={(e) => move(task, e.target.value as TaskStatus)}
            >
              {Object.entries(TASK_STATUS_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Button variant="ghost" onClick={() => remove(task)}>
              Remove
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

export function Tasks({ team }: { team: TeamOption[] }) {
  const [status, setStatus] = useState("");
  const tasks = useApiData<Task[] | Paginated<Task>>(
    `/api/v1/business/tasks/${status ? `?status=${status}` : ""}`,
  );
  const jobs = useApiData<Paginated<Job>>("/api/v1/business/jobs/");
  const list = tasks.data ? ("results" in tasks.data ? tasks.data.results : tasks.data) : null;

  return (
    <div className="space-y-5">
      <TaskForm jobs={jobs.data?.results} team={team} onSaved={tasks.reload} />
      <Select
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="w-auto"
        aria-label="Show"
      >
        <option value="">All tasks</option>
        {Object.entries(TASK_STATUS_LABEL).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <ErrorText message={tasks.error} />
      {list ? <TaskList tasks={list} onChanged={tasks.reload} /> : <Loading />}
    </div>
  );
}
