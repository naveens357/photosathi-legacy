"use client";
/**
 * One client (D-079): contact details, private notes and tags, their
 * history in numbers, every job, follow-ups, and quotes and invoices.
 */
import { ArrowLeft, FilePlus2, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  Container,
  ErrorText,
  Field,
  Input,
  Loading,
  SuccessText,
  Textarea,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { type ClientDetail, DOCUMENT_STATUS_LABEL } from "@/lib/business";
import { formatDate } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import { useApiData } from "@/lib/useApiData";

import { JobStatusBadge, money, Stat } from "../../bits";
import { TaskForm, TaskList } from "../../Tasks";

type Draft = { name: string; phone: string; email: string; notes: string; tags: string };

function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const client = useApiData<ClientDetail>(`/api/v1/business/clients/${id}/`);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  if (client.error) {
    return (
      <Container className="py-8">
        <ErrorText message="This client doesn't exist or isn't yours." />
      </Container>
    );
  }
  if (!client.data) return <Loading />;
  const data = client.data;
  const form: Draft = draft ?? {
    name: data.name,
    phone: data.phone,
    email: data.email,
    notes: data.notes,
    tags: data.tags.join(", "),
  };
  const set = (key: keyof Draft) => (value: string) => {
    setSaved(false);
    setDraft({ ...form, [key]: value });
  };

  async function save() {
    setErrors({});
    try {
      await api(`/api/v1/business/clients/${id}/`, {
        method: "PATCH",
        body: {
          ...form,
          // Tags are typed as a comma-separated list.
          tags: form.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
      });
      setDraft(null);
      setSaved(true);
      client.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  async function remove() {
    try {
      await api(`/api/v1/business/clients/${id}/`, { method: "DELETE" });
      router.push("/business?tab=Clients");
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  return (
    <Container className="space-y-6 py-8">
      <Link
        href="/business?tab=Clients"
        className="type-body-sm inline-flex items-center gap-1 text-brand-text hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> All clients
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="type-h1">{data.name}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.on_photosathi && <Badge tone="brand">Booked on PhotoSathi</Badge>}
            {data.stats.repeat && <Badge tone="success">Repeat client</Badge>}
            {data.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink
            href={`/business/documents/new?kind=quote&client=${data.id}`}
            variant="outline"
            icon={FilePlus2}
          >
            New quote
          </ButtonLink>
          <ButtonLink
            href={`/business/documents/new?kind=invoice&client=${data.id}`}
            icon={FilePlus2}
          >
            New invoice
          </ButtonLink>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Jobs" value={String(data.stats.jobs)} />
        <Stat
          label="Total spent"
          value={money(data.stats.total_spend)}
          note={`${money(data.stats.received)} received`}
        />
        <Stat
          label="First shoot"
          value={data.stats.first_shoot ? formatDate(data.stats.first_shoot) : "-"}
        />
        <Stat
          label="Last shoot"
          value={data.stats.last_shoot ? formatDate(data.stats.last_shoot) : "-"}
        />
      </div>

      <Card className="space-y-4">
        <h2 className="type-h3">Details and private notes</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" error={errors.name}>
            <Input
              value={form.name}
              onChange={(e) => set("name")(e.target.value)}
              maxLength={120}
            />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <Input
              value={form.phone}
              onChange={(e) => set("phone")(e.target.value)}
              maxLength={30}
            />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} />
          </Field>
        </div>
        <Field
          label="Tags"
          hint="Separated by commas, e.g. VIP, repeat client, referral"
          error={errors.tags}
        >
          <Input value={form.tags} onChange={(e) => set("tags")(e.target.value)} />
        </Field>
        <Field label="Notes" hint="Only you see these." error={errors.notes}>
          <Textarea
            rows={4}
            maxLength={3000}
            value={form.notes}
            onChange={(e) => set("notes")(e.target.value)}
          />
        </Field>
        <ErrorText message={errors.form ?? errors.client} />
        <SuccessText message={saved ? "Saved." : null} />
        <div className="flex flex-wrap gap-2">
          <Button icon={Save} onClick={save} disabled={draft === null}>
            Save
          </Button>
          {!data.on_photosathi && (
            <Button variant="ghost" icon={Trash2} onClick={remove}>
              Delete client
            </Button>
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="type-h3">Follow-ups</h2>
        <TaskForm clientId={data.id} team={[]} onSaved={client.reload} />
        <TaskList tasks={data.tasks} onChanged={client.reload} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="type-h3">Jobs</h2>
          {data.jobs.length === 0 ? (
            <p className="type-body-sm text-muted">No jobs yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.jobs.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <Link
                      href={`/business/jobs/${job.id}`}
                      className="font-semibold text-brand-text hover:underline"
                    >
                      {job.title}
                    </Link>
                    <span className="type-body-sm block text-muted">
                      {formatDays(job.event_dates) || "No date"}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{money(job.money.price)}</span>
                    <JobStatusBadge status={job.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="space-y-3">
          <h2 className="type-h3">Quotes and invoices</h2>
          {data.documents.length === 0 ? (
            <p className="type-body-sm text-muted">None yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.documents.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link
                    href={`/business/documents/${doc.id}`}
                    className="font-semibold text-brand-text hover:underline"
                  >
                    {doc.number} · {doc.title}
                  </Link>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{money(doc.total)}</span>
                    <Badge>{DOCUMENT_STATUS_LABEL[doc.status]}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Container>
  );
}

export default function BusinessClientPage() {
  return <RequireUser role="creator">{() => <ClientPage />}</RequireUser>;
}
