"use client";
/**
 * Jobs (D-078): every shoot in one list, from PhotoSathi bookings and from
 * outside (phone, Instagram, walk-ins), with price, money received and
 * profit. Outside jobs are added here; confirmed ones block the calendar
 * so clients can't book the same days.
 */
import { BriefcaseBusiness, Plus } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";

import { Dialog } from "@/components/Dialog";
import {
  Badge,
  Button,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Select,
  Textarea,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { type Job, JOB_STATUS_LABEL, type JobStatus } from "@/lib/business";
import { formatDays } from "@/lib/nepaliDate";
import type { Category, Choices, Paginated } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { JobStatusBadge, money, Table } from "./bits";

type Draft = {
  title: string;
  client_name: string;
  client_phone: string;
  category: string;
  dates: string;
  district: string;
  location: string;
  price_npr: string;
  status: JobStatus;
  notes: string;
};

const EMPTY: Draft = {
  title: "",
  client_name: "",
  client_phone: "",
  category: "",
  dates: "",
  district: "",
  location: "",
  price_npr: "",
  status: "confirmed",
  notes: "",
};

/** The form for a new outside job. */
export function JobForm({ onSaved }: { onSaved: (job: Job) => void }) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);

  useEffect(() => {
    api<Category[]>("/api/v1/categories/")
      .then(setCategories)
      .catch(() => {});
    api<Choices>("/api/v1/choices/")
      .then((choices) => setDistricts(Object.values(choices.districts).flat()))
      .catch(() => {});
  }, []);

  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const job = await api<Job>("/api/v1/business/jobs/", {
        method: "POST",
        body: {
          ...draft,
          category: draft.category || null,
          price_npr: draft.price_npr ? Number(draft.price_npr) : null,
          // Several days are typed as dates separated by commas.
          event_dates: draft.dates
            .split(",")
            .map((d) => d.trim())
            .filter(Boolean),
        },
      });
      setDraft(EMPTY);
      onSaved(job);
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Job name" required error={errors.title}>
        <Input
          value={draft.title}
          onChange={(e) => set("title")(e.target.value)}
          placeholder="e.g. Sharma wedding"
          maxLength={150}
          required
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client" error={errors.client_name}>
          <Input
            value={draft.client_name}
            onChange={(e) => set("client_name")(e.target.value)}
            maxLength={120}
          />
        </Field>
        <Field label="Client phone" hint="Private to you." error={errors.client_phone}>
          <Input
            value={draft.client_phone}
            onChange={(e) => set("client_phone")(e.target.value)}
            inputMode="tel"
            maxLength={30}
          />
        </Field>
        <Field label="Shoot type" error={errors.category}>
          <Select value={draft.category} onChange={(e) => set("category")(e.target.value)}>
            <option value="">Not set</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status" error={errors.status}>
          <Select value={draft.status} onChange={(e) => set("status")(e.target.value)}>
            {Object.entries(JOB_STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Shoot days"
          hint="YYYY-MM-DD; several days separated by commas. Confirmed jobs block these days for bookings."
          error={errors.event_dates}
        >
          <Input
            value={draft.dates}
            onChange={(e) => set("dates")(e.target.value)}
            placeholder="2026-12-12"
          />
        </Field>
        <Field label="Agreed price (NPR)" error={errors.price_npr}>
          <Input
            type="number"
            min={1}
            value={draft.price_npr}
            onChange={(e) => set("price_npr")(e.target.value)}
          />
        </Field>
        <Field label="District" error={errors.district}>
          <Select value={draft.district} onChange={(e) => set("district")(e.target.value)}>
            <option value="">Not set</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Place" error={errors.location}>
          <Input
            value={draft.location}
            onChange={(e) => set("location")(e.target.value)}
            maxLength={200}
          />
        </Field>
      </div>
      <Field label="Notes" error={errors.notes}>
        <Textarea
          value={draft.notes}
          onChange={(e) => set("notes")(e.target.value)}
          rows={3}
          maxLength={2000}
        />
      </Field>
      <ErrorText message={errors.form} />
      <Button type="submit" loading={busy} icon={Plus}>
        Add job
      </Button>
    </form>
  );
}

export function Jobs() {
  const [status, setStatus] = useState("");
  const { data, error, reload } = useApiData<Paginated<Job>>(
    `/api/v1/business/jobs/${status ? `?status=${status}` : ""}`,
  );
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="w-auto"
          aria-label="Status"
        >
          <option value="">All jobs</option>
          {Object.entries(JOB_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Button icon={Plus} onClick={() => setAdding(true)}>
          Add an outside job
        </Button>
      </div>
      <ErrorText message={error} />
      {!data ? (
        <Loading />
      ) : data.results.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="No jobs yet"
          text="Confirmed PhotoSathi bookings appear here by themselves. Add shoots you got elsewhere to keep all your work in one place."
        />
      ) : (
        <Table head={["Job", "Days", "Status", "Price", "Received", "Profit"]}>
          {data.results.map((job) => (
            <tr key={job.id}>
              <td className="px-3 py-2">
                <Link
                  href={`/business/jobs/${job.id}`}
                  className="font-semibold text-brand-text hover:underline"
                >
                  {job.title}
                </Link>
                <span className="mt-0.5 flex flex-wrap gap-1.5">
                  <Badge tone={job.source === "app" ? "brand" : "neutral"}>
                    {job.source === "app" ? "PhotoSathi" : "Outside"}
                  </Badge>
                </span>
              </td>
              <td className="px-3 py-2">{formatDays(job.event_dates) || "-"}</td>
              <td className="px-3 py-2">
                <JobStatusBadge status={job.status} />
              </td>
              <td className="px-3 py-2 tabular-nums">{money(job.money.price)}</td>
              <td className="px-3 py-2 tabular-nums">{money(job.money.received)}</td>
              <td className="px-3 py-2 tabular-nums">{money(job.money.profit)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add an outside job" wide>
        <JobForm
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      </Dialog>
    </div>
  );
}
