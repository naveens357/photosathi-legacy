"use client";
/**
 * Money (D-078): the books. Payments recorded on PhotoSathi bookings
 * appear by themselves; everything else (outside job payments, rent,
 * equipment, salaries, freelancer fees) is entered here.
 */
import { Plus, Wallet } from "lucide-react";
import { type FormEvent, useState } from "react";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Select,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import {
  CATEGORY_LABEL,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Job,
  type MoneyKind,
  type MoneyLine,
} from "@/lib/business";
import { formatDate, todayISO } from "@/lib/format";
import type { Paginated } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { money, Table } from "./bits";
import type { TeamOption } from "./Tasks";

/** Record money in or out; `jobId` links it to one job. */
export function MoneyForm({
  jobId,
  jobs,
  team,
  onSaved,
}: {
  jobId?: number;
  jobs?: Job[];
  team: TeamOption[];
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<MoneyKind>("income");
  const [category, setCategory] = useState("job_payment");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [job, setJob] = useState(jobId ? String(jobId) : "");
  const [member, setMember] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const categories = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const paysPerson = category === "salary" || category === "freelancer";

  function changeKind(next: MoneyKind) {
    setKind(next);
    setCategory(next === "income" ? "job_payment" : "travel");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/v1/business/money/", {
        method: "POST",
        body: {
          kind,
          category,
          amount_npr: Number(amount),
          date,
          job: job ? Number(job) : null,
          member: paysPerson && member ? Number(member) : null,
          note,
        },
      });
      setAmount("");
      setNote("");
      onSaved();
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Money">
        <Select value={kind} onChange={(e) => changeKind(e.target.value as MoneyKind)}>
          <option value="income">In (received)</option>
          <option value="expense">Out (spent)</option>
        </Select>
      </Field>
      <Field label="For" error={errors.category}>
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          {Object.entries(categories).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Amount (NPR)" error={errors.amount_npr}>
        <Input
          type="number"
          min={1}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </Field>
      <Field label="Date" error={errors.date}>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      {!jobId && (
        <Field label="Job (optional)" error={errors.job}>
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
      {paysPerson && team.length > 0 && (
        <Field label="Paid to" error={errors.member}>
          <Select value={member} onChange={(e) => setMember(e.target.value)}>
            <option value="">Choose</option>
            {team.map((m) => (
              <option key={m.member_id} value={m.member_id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Note" error={errors.note}>
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </Field>
      <Button type="submit" icon={Plus} loading={busy}>
        Record
      </Button>
      <div className="sm:col-span-2 lg:col-span-4">
        <ErrorText message={errors.form} />
      </div>
    </form>
  );
}

export function Money({ team }: { team: TeamOption[] }) {
  const ledger = useApiData<MoneyLine[]>("/api/v1/business/ledger/");
  const jobs = useApiData<Paginated<Job>>("/api/v1/business/jobs/");

  async function remove(id: number) {
    await api(`/api/v1/business/money/${id}/`, { method: "DELETE" }).catch(() => {});
    ledger.reload();
  }

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="type-h3 mb-4">Record money</h2>
        <MoneyForm jobs={jobs.data?.results} team={team} onSaved={ledger.reload} />
      </Card>
      <ErrorText message={ledger.error} />
      {!ledger.data ? (
        <Loading />
      ) : ledger.data.length === 0 ? (
        <EmptyState icon={Wallet} title="No money recorded yet" />
      ) : (
        <Table head={["Date", "What", "Category", "In", "Out", ""]}>
          {ledger.data.map((line, index) => (
            <tr key={line.id ?? `app-${index}`}>
              <td className="px-3 py-2 whitespace-nowrap">{formatDate(line.date)}</td>
              <td className="px-3 py-2">
                {line.label} {line.source === "app" && <Badge tone="brand">PhotoSathi</Badge>}
              </td>
              <td className="px-3 py-2">{CATEGORY_LABEL[line.category] ?? line.category}</td>
              <td className="px-3 py-2 tabular-nums text-success-text">
                {line.kind === "income" ? money(line.amount) : ""}
              </td>
              <td className="px-3 py-2 tabular-nums">
                {line.kind === "expense" ? money(line.amount) : ""}
              </td>
              <td className="px-3 py-2">
                {line.id !== null && (
                  <Button variant="ghost" onClick={() => remove(line.id as number)}>
                    Delete
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
