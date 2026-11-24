"use client";
/**
 * Make or edit a quote or invoice (D-079): who it's for, the lines, a
 * discount and notes; then download it as a PDF, mark an invoice paid
 * (the money is recorded once), or turn an accepted quote into an
 * invoice. `/business/documents/new?kind=invoice&client=4` starts one.
 */
import { ArrowLeft, CheckCircle2, Download, FileOutput, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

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
  type BusinessDocument,
  type Client,
  type DocumentKind,
  type DocumentLine,
  DOCUMENT_STATUS_LABEL,
  type DocumentStatus,
  type Job,
} from "@/lib/business";
import { todayISO } from "@/lib/format";
import type { Paginated } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { money } from "../../bits";

type Draft = Omit<
  BusinessDocument,
  "id" | "number" | "subtotal" | "total" | "client_name" | "job_title"
>;

function blank(kind: DocumentKind, client: number | null): Draft {
  const today = todayISO();
  const due = new Date();
  due.setDate(due.getDate() + 14);
  return {
    kind,
    client,
    job: null,
    title: "",
    issue_date: today,
    due_date: due.toISOString().slice(0, 10),
    items: [{ description: "", quantity: 1, unit_price_npr: 0 }],
    discount_npr: 0,
    notes: "",
    status: "draft",
  };
}

function Editor() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const isNew = id === "new";
  const existing = useApiData<BusinessDocument>(isNew ? null : `/api/v1/business/documents/${id}/`);
  const clients = useApiData<Paginated<Client>>("/api/v1/business/clients/");
  const jobs = useApiData<Paginated<Job>>("/api/v1/business/jobs/");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNew) {
      const kind = params.get("kind") === "quote" ? "quote" : "invoice";
      const client = Number(params.get("client")) || null;
      setDraft(blank(kind, client));
    }
  }, [isNew, params]);

  const doc = existing.data;
  const form: Draft | null = draft ?? (doc ? { ...doc } : null);
  if (existing.error) {
    return (
      <Container className="py-8">
        <ErrorText message="This document doesn't exist or isn't yours." />
      </Container>
    );
  }
  if (!form) return <Loading />;

  const paid = doc?.status === "paid";
  const subtotal = form.items.reduce(
    (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unit_price_npr) || 0),
    0,
  );
  const total = Math.max(0, subtotal - (Number(form.discount_npr) || 0));
  const kindLabel = form.kind === "quote" ? "quote" : "invoice";

  function update(patch: Partial<Draft>) {
    setDraft({ ...(form as Draft), ...patch });
  }
  function setLine(index: number, patch: Partial<DocumentLine>) {
    update({ items: form!.items.map((line, i) => (i === index ? { ...line, ...patch } : line)) });
  }

  async function save(): Promise<BusinessDocument | null> {
    setBusy(true);
    setErrors({});
    try {
      const body = {
        ...form,
        items: form!.items.map((l) => ({
          ...l,
          quantity: Number(l.quantity),
          unit_price_npr: Number(l.unit_price_npr),
        })),
        discount_npr: Number(form!.discount_npr) || 0,
        due_date: form!.due_date || null,
      };
      const result = await api<BusinessDocument>(
        isNew ? "/api/v1/business/documents/" : `/api/v1/business/documents/${id}/`,
        { method: isNew ? "POST" : "PATCH", body },
      );
      setDraft(null);
      if (isNew) router.replace(`/business/documents/${result.id}`);
      else existing.reload();
      return result;
    } catch (error) {
      setErrors(fieldErrors(error));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function action(path: string, then?: (result: BusinessDocument) => void) {
    setErrors({});
    try {
      const result = await api<BusinessDocument>(`/api/v1/business/documents/${id}/${path}/`, {
        method: "POST",
      });
      if (then) then(result);
      else existing.reload();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  async function downloadPdf() {
    // Saved first, so the PDF shows what's on screen.
    if (draft !== null && !(await save())) return;
    try {
      const { url } = await api<{ url: string }>(`/api/v1/business/documents/${id}/pdf-link/`, {
        method: "POST",
      });
      window.open(url, "_blank", "noopener");
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  async function remove() {
    try {
      await api(`/api/v1/business/documents/${id}/`, { method: "DELETE" });
      router.push("/business?tab=Quotes+and+invoices");
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  const statuses: DocumentStatus[] =
    form.kind === "quote"
      ? ["draft", "sent", "accepted", "declined", "cancelled"]
      : ["draft", "sent", "cancelled"];

  return (
    <Container className="space-y-6 py-8">
      <Link
        href="/business?tab=Quotes+and+invoices"
        className="type-body-sm inline-flex items-center gap-1 text-brand-text hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> All quotes and invoices
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="type-h1">{isNew ? `New ${kindLabel}` : doc?.number}</h1>
          {doc && (
            <Badge tone={paid ? "success" : "neutral"}>{DOCUMENT_STATUS_LABEL[doc.status]}</Badge>
          )}
        </div>
        {!isNew && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={Download} onClick={downloadPdf}>
              Download PDF
            </Button>
            {form.kind === "invoice" && !paid && (
              <Button icon={CheckCircle2} onClick={() => action("mark-paid")}>
                Mark paid
              </Button>
            )}
            {form.kind === "quote" && (
              <Button
                icon={FileOutput}
                onClick={() =>
                  action("to-invoice", (invoice) =>
                    router.push(`/business/documents/${invoice.id}`),
                  )
                }
              >
                Turn into invoice
              </Button>
            )}
          </div>
        )}
      </header>
      <ErrorText message={errors.form ?? errors.status} />

      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What it's for" error={errors.title}>
            <Input
              value={form.title}
              onChange={(e) => update({ title: e.target.value })}
              maxLength={150}
              placeholder="e.g. Wedding photography and album"
              disabled={paid}
            />
          </Field>
          <Field label="Client" error={errors.client}>
            <Select
              value={form.client ?? ""}
              onChange={(e) => update({ client: e.target.value ? Number(e.target.value) : null })}
              disabled={paid}
            >
              <option value="">No client</option>
              {(clients.data?.results ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Job (optional)" error={errors.job}>
            <Select
              value={form.job ?? ""}
              onChange={(e) => update({ job: e.target.value ? Number(e.target.value) : null })}
              disabled={paid}
            >
              <option value="">No job</option>
              {(jobs.data?.results ?? []).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </Select>
          </Field>
          {!isNew && !paid && (
            <Field label="Status" error={errors.status}>
              <Select
                value={form.status}
                onChange={(e) => update({ status: e.target.value as DocumentStatus })}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {DOCUMENT_STATUS_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Date" error={errors.issue_date}>
            <Input
              type="date"
              value={form.issue_date}
              onChange={(e) => update({ issue_date: e.target.value })}
              disabled={paid}
            />
          </Field>
          <Field label={form.kind === "quote" ? "Valid until" : "Pay by"} error={errors.due_date}>
            <Input
              type="date"
              value={form.due_date ?? ""}
              onChange={(e) => update({ due_date: e.target.value || null })}
              disabled={paid}
            />
          </Field>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="type-h3">Lines</h2>
        <ErrorText message={errors.items} />
        {form.items.map((line, index) => (
          <div key={index} className="grid items-end gap-3 sm:grid-cols-[3fr_1fr_1.5fr_1.5fr_auto]">
            <Field label="Description">
              <Input
                value={line.description}
                onChange={(e) => setLine(index, { description: e.target.value })}
                maxLength={200}
                disabled={paid}
              />
            </Field>
            <Field label="Qty">
              <Input
                type="number"
                min={1}
                value={line.quantity}
                onChange={(e) => setLine(index, { quantity: Number(e.target.value) })}
                disabled={paid}
              />
            </Field>
            <Field label="Unit price (NPR)">
              <Input
                type="number"
                min={0}
                value={line.unit_price_npr}
                onChange={(e) => setLine(index, { unit_price_npr: Number(e.target.value) })}
                disabled={paid}
              />
            </Field>
            <p className="type-body h-11 content-center tabular-nums">
              {money(line.quantity * line.unit_price_npr)}
            </p>
            {!paid && form.items.length > 1 && (
              <Button
                variant="ghost"
                aria-label={`Remove line ${index + 1}`}
                icon={Trash2}
                onClick={() => update({ items: form.items.filter((_, i) => i !== index) })}
              />
            )}
          </div>
        ))}
        {!paid && (
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() =>
              update({
                items: [...form.items, { description: "", quantity: 1, unit_price_npr: 0 }],
              })
            }
          >
            Add a line
          </Button>
        )}
        <div className="ml-auto grid max-w-xs gap-2 pt-3">
          <p className="flex justify-between">
            <span>Subtotal</span>
            <span className="tabular-nums">{money(subtotal)}</span>
          </p>
          <Field label="Discount (NPR)" error={errors.discount_npr}>
            <Input
              type="number"
              min={0}
              value={form.discount_npr}
              onChange={(e) => update({ discount_npr: Number(e.target.value) })}
              disabled={paid}
            />
          </Field>
          <p className="type-h3 flex justify-between">
            <span>Total</span>
            <span className="tabular-nums">{money(total)}</span>
          </p>
        </div>
      </Card>

      <Card className="space-y-3">
        <Field
          label="Notes on the document"
          hint="e.g. 50% advance to confirm; bank or eSewa details."
          error={errors.notes}
        >
          <Textarea
            rows={3}
            maxLength={2000}
            value={form.notes}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button icon={Save} loading={busy} onClick={save} disabled={!isNew && draft === null}>
            {isNew ? `Create ${kindLabel}` : "Save"}
          </Button>
          {!isNew && !paid && (
            <Button variant="ghost" icon={Trash2} onClick={remove}>
              Delete
            </Button>
          )}
        </div>
      </Card>
    </Container>
  );
}

export default function DocumentPage() {
  return (
    <RequireUser role="creator">
      {() => (
        // useSearchParams needs a Suspense boundary for Next.js to pre-render.
        <Suspense fallback={<Loading />}>
          <Editor />
        </Suspense>
      )}
    </RequireUser>
  );
}
