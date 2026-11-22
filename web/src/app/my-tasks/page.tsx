"use client";
/**
 * My tasks (D-078): work studios gave me as a team member, with the job
 * and due date. I can mark progress; I never see the studio's money.
 */
import { ListChecks } from "lucide-react";

import { useApiData } from "@/app/business/useApiData";
import { RequireUser } from "@/components/RequireUser";
import { Container, EmptyState, ErrorText, Loading, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { type MyTask, TASK_STATUS_LABEL, type TaskStatus } from "@/lib/business";
import { formatDate, todayISO } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";

import { TaskStatusBadge } from "../business/bits";

function MyTasks() {
  const tasks = useApiData<MyTask[]>("/api/v1/business/my-tasks/");
  const today = todayISO();

  async function move(task: MyTask, status: TaskStatus) {
    await api(`/api/v1/business/my-tasks/${task.id}/`, { method: "PATCH", body: { status } }).catch(
      () => {},
    );
    tasks.reload();
  }

  return (
    <Container className="py-8">
      <PageHeader title="My tasks" description="Work the studios you're part of have given you." />
      <ErrorText message={tasks.error} />
      {!tasks.data ? (
        <Loading />
      ) : tasks.data.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No tasks"
          text="When a studio you've joined gives you a task, it appears here."
        />
      ) : (
        <ul className="divide-y divide-line rounded-md border border-line">
          {tasks.data.map((task) => {
            const late = task.status !== "done" && task.due_date && task.due_date < today;
            return (
              <li key={task.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="min-w-0 flex-1">
                  <span className="type-body block font-semibold">
                    {task.kind === "deliverable" && (
                      <span className="text-brand-text">Deliverable · </span>
                    )}
                    {task.title}
                  </span>
                  <span
                    className={`type-body-sm block ${late ? "text-danger-text" : "text-muted"}`}
                  >
                    {[
                      task.studio,
                      task.job_title,
                      task.job_dates?.length ? formatDays(task.job_dates) : null,
                      task.due_date && `${late ? "Overdue: " : "Due "}${formatDate(task.due_date)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {task.details && <span className="type-body-sm mt-1 block">{task.details}</span>}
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
              </li>
            );
          })}
        </ul>
      )}
    </Container>
  );
}

export default function MyTasksPage() {
  return <RequireUser role="creator">{() => <MyTasks />}</RequireUser>;
}
