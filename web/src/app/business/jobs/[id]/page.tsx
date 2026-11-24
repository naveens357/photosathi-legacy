"use client";
/**
 * One job in the business manager (D-078): its money (price, received,
 * crew, stock, other costs and profit), who works on it and for what fee,
 * its tasks and deliverables, stock used, and money linked to it.
 */
import { ArrowLeft, ExternalLink, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import {
  Badge,
  Button,
  Card,
  Container,
  ErrorText,
  Field,
  Input,
  Loading,
  Select,
  Textarea,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import {
  CATEGORY_LABEL,
  type JobDetail,
  JOB_STATUS_LABEL,
  type JobStatus,
  type StaffReport,
  STOCK_REASON_LABEL,
} from "@/lib/business";
import { formatDate, TEAM_ROLE_LABEL } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import type { TeamRole, User } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { JobStatusBadge, money, Stat } from "../../bits";
import { MoneyForm } from "../../Money";
import { TaskForm, TaskList } from "../../Tasks";

function CrewForm({
  jobId,
  team,
  onSaved,
}: {
  jobId: number;
  team: StaffReport["members"];
  onSaved: () => void;
}) {
  const [member, setMember] = useState("");
  const [role, setRole] = useState<TeamRole>("photographer");
  const [fee, setFee] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function pick(id: string) {
    setMember(id);
    const row = team.find((m) => String(m.member_id) === id);
    if (row) {
      setRole(row.role);
      // Salaried staff are covered by their salary; freelancers get their usual fee.
      setFee(
        row.pay_type === "salary" ? "0" : row.default_fee_npr ? String(row.default_fee_npr) : "",
      );
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    try {
      await api("/api/v1/business/assignments/", {
        method: "POST",
        body: { job: jobId, member: Number(member), role, fee_npr: Number(fee) || 0 },
      });
      setMember("");
      setFee("");
      onSaved();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  return (
    <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
      <Field label="Team member" error={errors.member}>
        <Select value={member} onChange={(e) => pick(e.target.value)} required>
          <option value="">Choose</option>
          {team.map((m) => (
            <option key={m.member_id} value={m.member_id}>
              {m.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Role" error={errors.role}>
        <Select value={role} onChange={(e) => setRole(e.target.value as TeamRole)}>
          {Object.entries(TEAM_ROLE_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Fee (NPR)" hint="0 for salaried staff" error={errors.fee_npr}>
        <Input type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} />
      </Field>
      <Button type="submit" icon={UserPlus}>
        Add
      </Button>
      <div className="sm:col-span-4">
        <ErrorText message={errors.form} />
      </div>
    </form>
  );
}

function JobPage({ user }: { user: User }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const job = useApiData<JobDetail>(`/api/v1/business/jobs/${id}/`);
  const studio = user.creator_kind === "studio";
  const team = useApiData<StaffReport>(studio ? "/api/v1/business/team/" : null);
  const members = team.data?.members ?? [];
  const [notes, setNotes] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (job.error) {
    return (
      <Container className="py-8">
        <ErrorText message="This job doesn't exist or isn't yours." />
      </Container>
    );
  }
  if (!job.data) return <Loading />;
  const data = job.data;
  const m = data.money;
  const statuses: JobStatus[] =
    data.source === "app"
      ? ["confirmed", "editing"]
      : (Object.keys(JOB_STATUS_LABEL) as JobStatus[]);

  async function update(body: Record<string, unknown>) {
    setError(null);
    try {
      await api(`/api/v1/business/jobs/${id}/`, { method: "PATCH", body });
      job.reload();
    } catch (e) {
      setError(Object.values(fieldErrors(e))[0] ?? null);
    }
  }

  async function removeJob() {
    await api(`/api/v1/business/jobs/${id}/`, { method: "DELETE" }).catch(() => {});
    router.push("/business?tab=Jobs");
  }

  async function removeCrew(assignmentId: number) {
    await api(`/api/v1/business/assignments/${assignmentId}/`, { method: "DELETE" }).catch(
      () => {},
    );
    job.reload();
  }

  return (
    <Container className="space-y-6 py-8">
      <Link
        href="/business?tab=Jobs"
        className="type-body-sm inline-flex items-center gap-1 text-brand-text hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> All jobs
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="type-h1 break-words">{data.title}</h1>
          <p className="type-body mt-1 text-muted">
            {[
              data.client_name,
              data.category_name,
              formatDays(data.event_dates),
              data.location,
              data.district,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <JobStatusBadge status={data.status} />
            <Badge tone={data.source === "app" ? "brand" : "neutral"}>
              {data.source === "app" ? "PhotoSathi booking" : "Outside job"}
            </Badge>
            {data.client_phone && (
              <span className="type-body-sm text-muted">{data.client_phone}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="job-status">
            Status
          </label>
          <Select
            id="job-status"
            className="w-auto"
            value={data.status}
            onChange={(e) => update({ status: e.target.value })}
          >
            {statuses.map((value) => (
              <option key={value} value={value}>
                {JOB_STATUS_LABEL[value]}
              </option>
            ))}
          </Select>
          {data.booking && (
            <Link
              href={`/bookings/${data.booking}`}
              className="type-body inline-flex h-11 items-center gap-1.5 rounded-sm border border-line px-4 font-semibold hover:bg-sunken"
            >
              <ExternalLink className="h-4 w-4" aria-hidden /> Open booking
            </Link>
          )}
          {data.source === "outside" && (
            <Button variant="ghost" icon={Trash2} onClick={removeJob}>
              Delete
            </Button>
          )}
        </div>
      </header>
      <ErrorText message={error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Price" value={money(m.price)} />
        <Stat
          label="Received"
          value={money(m.received)}
          note={m.balance ? `${money(m.balance)} still to come` : undefined}
        />
        <Stat
          label="Costs"
          value={money(m.costs)}
          note={`Crew ${money(m.crew)} · Stock ${money(m.stock)} · Other ${money(m.other)}`}
        />
        <Stat
          label="Profit"
          value={money(m.profit)}
          tone={m.profit === null ? undefined : m.profit >= 0 ? "good" : "bad"}
        />
      </div>

      {studio && (
        <Card className="space-y-4">
          <h2 className="type-h3">Crew on this job</h2>
          {data.assignments.length > 0 && (
            <ul className="divide-y divide-line rounded-md border border-line">
              {data.assignments.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <span>
                    <span className="font-semibold">{a.member_name}</span>
                    <span className="type-body-sm block text-muted">{TEAM_ROLE_LABEL[a.role]}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums">
                      {a.fee_npr ? money(a.fee_npr) : "Salaried"}
                    </span>
                    <Button variant="ghost" onClick={() => removeCrew(a.id)}>
                      Remove
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {members.length > 0 ? (
            <CrewForm jobId={data.id} team={members} onSaved={job.reload} />
          ) : (
            <p className="type-body-sm text-muted">Add team members from My studio first.</p>
          )}
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="type-h3">Tasks and deliverables</h2>
        <TaskForm jobId={data.id} team={members} onSaved={job.reload} />
        <TaskList tasks={data.tasks} onChanged={job.reload} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="type-h3">Stock used</h2>
          {data.stock_used.length === 0 ? (
            <p className="type-body-sm text-muted">
              None yet. Use stock on this job from the Stock tab.
            </p>
          ) : (
            <ul className="space-y-1">
              {data.stock_used.map((s) => (
                <li key={s.id} className="flex justify-between gap-3">
                  <span>
                    {Math.abs(s.change)} × {s.note || STOCK_REASON_LABEL[s.reason]}
                  </span>
                  <span className="tabular-nums">
                    {money(Math.abs(s.change) * s.unit_cost_npr)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="space-y-3">
          <h2 className="type-h3">Notes</h2>
          <Textarea
            rows={4}
            maxLength={2000}
            value={notes ?? data.notes}
            onChange={(e) => setNotes(e.target.value)}
            aria-label="Notes"
          />
          <Button
            variant="outline"
            disabled={notes === null}
            onClick={() => update({ notes }).then(() => setNotes(null))}
          >
            Save notes
          </Button>
        </Card>
      </div>

      <Card className="space-y-4">
        <h2 className="type-h3">Money for this job</h2>
        {data.source === "app" && (
          <p className="type-body-sm text-muted">
            Client payments are recorded on the booking. Add costs (travel, rentals) or crew
            payments here.
          </p>
        )}
        <MoneyForm jobId={data.id} team={members} onSaved={job.reload} />
        {data.transactions.length > 0 && (
          <ul className="divide-y divide-line rounded-md border border-line">
            {data.transactions.map((t) => (
              <li key={t.id} className="flex flex-wrap justify-between gap-3 p-3">
                <span>
                  {CATEGORY_LABEL[t.category] ?? t.category}
                  {t.member_name && ` · ${t.member_name}`}
                  {t.note && <span className="type-body-sm block text-muted">{t.note}</span>}
                </span>
                <span className="tabular-nums">
                  {t.kind === "income" ? "+" : "−"} {money(t.amount_npr)}
                  <span className="type-body-sm block text-right text-muted">
                    {formatDate(t.date)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Container>
  );
}

export default function BusinessJobPage() {
  return <RequireUser role="creator">{(user) => <JobPage user={user} />}</RequireUser>;
}
