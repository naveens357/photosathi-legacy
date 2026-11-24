"use client";
/**
 * Team and pay (D-078), for studios: how each member is paid (monthly
 * salary or a fee per job), what they earned and were paid this year,
 * what freelancers are still owed, and a payroll button that records the
 * month's salaries once.
 */
import { Banknote, Users } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";

import { Dialog } from "@/components/Dialog";
import {
  Alert,
  Button,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Select,
  SuccessText,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { PAY_TYPE_LABEL, type PayType, type StaffReport, type StaffRow } from "@/lib/business";
import { TEAM_ROLE_LABEL, todayISO } from "@/lib/format";
import { useApiData } from "@/lib/useApiData";

import { money, Stat, Table } from "./bits";

function PayForm({ row, onSaved }: { row: StaffRow; onSaved: () => void }) {
  const [payType, setPayType] = useState<PayType>(row.pay_type);
  const [salary, setSalary] = useState(
    row.monthly_salary_npr ? String(row.monthly_salary_npr) : "",
  );
  const [fee, setFee] = useState(row.default_fee_npr ? String(row.default_fee_npr) : "");
  const [phone, setPhone] = useState(row.phone);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    try {
      await api(`/api/v1/business/team/${row.member_id}/pay/`, {
        method: "PUT",
        body: {
          pay_type: payType,
          monthly_salary_npr: payType === "salary" && salary ? Number(salary) : null,
          default_fee_npr: fee ? Number(fee) : null,
          phone,
        },
      });
      onSaved();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="How they're paid">
        <Select value={payType} onChange={(e) => setPayType(e.target.value as PayType)}>
          {Object.entries(PAY_TYPE_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      {payType === "salary" && (
        <Field label="Monthly salary (NPR)" error={errors.monthly_salary_npr}>
          <Input type="number" min={1} value={salary} onChange={(e) => setSalary(e.target.value)} />
        </Field>
      )}
      <Field
        label="Usual fee per job (NPR)"
        hint="Filled in when you put them on a job."
        error={errors.default_fee_npr}
      >
        <Input type="number" min={1} value={fee} onChange={(e) => setFee(e.target.value)} />
      </Field>
      <Field label="Phone" hint="Private to you." error={errors.phone}>
        <Input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
          maxLength={30}
        />
      </Field>
      <ErrorText message={errors.form} />
      <Button type="submit">Save</Button>
    </form>
  );
}

export function Team() {
  const report = useApiData<StaffReport>("/api/v1/business/team/");
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [payroll, setPayroll] = useState<string | null>(null);
  const [payrollError, setPayrollError] = useState<string | null>(null);
  const month = todayISO().slice(0, 7);

  async function runPayroll() {
    setPayroll(null);
    setPayrollError(null);
    try {
      const result = await api<{ created: number }>("/api/v1/business/payroll/", {
        method: "POST",
        body: { month },
      });
      setPayroll(
        result.created
          ? `Recorded ${result.created} salar${result.created === 1 ? "y" : "ies"} for this month.`
          : "This month's salaries were already recorded.",
      );
      report.reload();
    } catch (error) {
      setPayrollError(fieldErrors(error).month ?? fieldErrors(error).form);
    }
  }

  if (report.error) return <ErrorText message={report.error} />;
  if (!report.data) return <Loading />;
  const { members, totals, year } = report.data;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label={`Salaries paid in ${year}`}
          value={money(totals.salary_paid)}
          note="Permanent staff"
        />
        <Stat label={`Freelancer fees paid in ${year}`} value={money(totals.freelancer_paid)} />
        <Stat
          label="Still owed to freelancers"
          value={money(totals.owed)}
          tone={totals.owed ? "bad" : undefined}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={Banknote} onClick={runPayroll}>
          Record this month&apos;s salaries
        </Button>
        <Link
          href="/dashboard?tab=Team"
          className="type-body-sm font-semibold text-brand-text hover:underline"
        >
          Add or remove team members
        </Link>
      </div>
      <SuccessText message={payroll} />
      <ErrorText message={payrollError} />
      {members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No team members yet"
          text="Add your photographers, editors and assistants from My studio, then set how each is paid here."
        />
      ) : (
        <Table head={["Member", "Pay", "Jobs this year", "Paid this year", "Owed", ""]}>
          {members.map((row) => (
            <tr key={row.member_id}>
              <td className="px-3 py-2">
                <span className="font-semibold">{row.name}</span>
                <span className="block text-muted">{TEAM_ROLE_LABEL[row.role]}</span>
              </td>
              <td className="px-3 py-2">
                {row.pay_type === "salary"
                  ? `${money(row.monthly_salary_npr)} a month`
                  : row.default_fee_npr
                    ? `${money(row.default_fee_npr)} a job`
                    : "Per job"}
              </td>
              <td className="px-3 py-2 tabular-nums">{row.jobs}</td>
              <td className="px-3 py-2 tabular-nums">{money(row.paid_total)}</td>
              <td className="px-3 py-2 tabular-nums">{row.owed ? money(row.owed) : "-"}</td>
              <td className="px-3 py-2">
                <Button variant="outline" onClick={() => setEditing(row)}>
                  Pay settings
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Alert tone="info">
        Pay a freelancer or a salary from the Money tab (&quot;Freelancer fee&quot; or &quot;Staff
        salary&quot;), choosing the member, and it counts here.
      </Alert>
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `Pay for ${editing.name}` : ""}
      >
        {editing && (
          <PayForm
            key={editing.member_id}
            row={editing}
            onSaved={() => {
              setEditing(null);
              report.reload();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
