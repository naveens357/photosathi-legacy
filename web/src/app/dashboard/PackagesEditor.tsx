"use client";
/**
 * Package manager: add, hide/show and delete NPR packages (README §3,
 * MVP item 4).
 */
import { Eye, EyeOff, PackagePlus, Tag, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/Dialog";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Price,
  Select,
  Textarea,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import type {
  CancellationPolicy,
  Category,
  Choices,
  Package,
  Paginated,
  RateType,
} from "@/lib/types";

/** The three cancellation policies (D-062), with what each means. */
const POLICIES: { value: CancellationPolicy; label: string }[] = [
  { value: "flexible", label: "Flexible: free to cancel up to 7 days before" },
  { value: "moderate", label: "Moderate: free up to 30 days before, then the advance is kept" },
  { value: "strict", label: "Strict: the advance is kept once confirmed" },
];

const EMPTY = {
  title: "",
  description: "",
  category: "",
  price_npr: "",
  rate_type: "package" as RateType,
  cancellation_policy: "moderate" as CancellationPolicy,
};

export function PackagesEditor({
  categories,
  choices,
}: {
  categories: Category[];
  choices: Choices;
}) {
  const [packages, setPackages] = useState<Package[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Package | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<Paginated<Package>>("/api/v1/creators/me/packages/")
        .then((page) => setPackages(page.results))
        .catch(() =>
          setListError("We couldn't load your packages. Refresh the page to try again."),
        ),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/v1/creators/me/packages/", {
        method: "POST",
        body: { ...form, price_npr: Number(form.price_npr), category: form.category || null },
      });
      setForm(EMPTY);
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(pkg: Package) {
    try {
      await api(`/api/v1/creators/me/packages/${pkg.id}/`, {
        method: "PATCH",
        body: { is_active: !pkg.is_active },
      });
      load();
    } catch {
      setListError("That change wasn't saved. Please try again.");
    }
  }

  async function remove(pkg: Package) {
    setDeleting(null);
    try {
      await api(`/api/v1/creators/me/packages/${pkg.id}/`, { method: "DELETE" });
      load();
    } catch {
      setListError("We couldn't delete that package. Please try again.");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <section aria-labelledby="your-packages" className="min-w-0 space-y-4">
        <h2 id="your-packages" className="type-h3">
          Your packages
        </h2>
        <ErrorText message={listError} />
        {packages === null && !listError && <Loading />}
        {packages?.length === 0 && (
          <EmptyState
            icon={Tag}
            title="No packages yet"
            text="Add at least one package so clients can see your prices and book you."
          />
        )}
        {packages && packages.length > 0 && (
          <ul className="divide-y divide-line rounded-md border border-line bg-surface">
            {packages.map((pkg) => (
              <li key={pkg.id} className="flex flex-wrap items-start gap-4 p-5">
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="type-h4">{pkg.title}</h3>
                    {!pkg.is_active && <Badge icon={EyeOff}>Hidden from clients</Badge>}
                  </div>
                  {pkg.category_name && (
                    <p className="type-body-sm text-muted">{pkg.category_name}</p>
                  )}
                  {pkg.description && <p className="type-body mt-1">{pkg.description}</p>}
                  <p className="type-body-sm mt-1 text-muted">
                    Cancellation: {pkg.cancellation_text}
                  </p>
                </div>
                <Price amount={pkg.price_npr} rate={pkg.rate_type} />
                <div className="flex w-full gap-2 sm:w-auto">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={pkg.is_active ? EyeOff : Eye}
                    onClick={() => toggleActive(pkg)}
                  >
                    {pkg.is_active ? "Hide" : "Show"}
                  </Button>
                  <Button variant="danger" size="sm" icon={Trash2} onClick={() => setDeleting(pkg)}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card className="lg:self-start">
        <form className="space-y-4" onSubmit={add}>
          <h2 className="type-h3">Add a package</h2>
          <Field label="Title" required hint="For example: Full-day wedding" error={errors.title}>
            <Input
              required
              maxLength={100}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field
            label="What's included"
            hint="Hours, number of photos, editing, delivery time."
            error={errors.description}
          >
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <Field label="Shoot type" error={errors.category}>
            <Select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="">Any shoot type</option>
              {categories.map((category) => (
                <option key={category.id} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price in NPR" required error={errors.price_npr}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={form.price_npr}
                onChange={(e) => setForm({ ...form, price_npr: e.target.value })}
              />
            </Field>
            <Field label="Charged" error={errors.rate_type}>
              <Select
                value={form.rate_type}
                onChange={(e) => setForm({ ...form, rate_type: e.target.value as RateType })}
              >
                {choices.rate_types.map((rate) => (
                  <option key={rate.value} value={rate.value}>
                    {rate.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label="If the client cancels"
            hint="Shown on your profile and on every booking of this package."
            error={errors.cancellation_policy}
          >
            <Select
              value={form.cancellation_policy}
              onChange={(e) =>
                setForm({ ...form, cancellation_policy: e.target.value as CancellationPolicy })
              }
            >
              {POLICIES.map((policy) => (
                <option key={policy.value} value={policy.value}>
                  {policy.label}
                </option>
              ))}
            </Select>
          </Field>
          <ErrorText message={errors.form} />
          <Button type="submit" icon={PackagePlus} className="w-full" loading={busy}>
            Add package
          </Button>
        </form>
      </Card>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${deleting?.title ?? ""}”?`}
        body="Clients can no longer book it. Bookings already made with this package keep their details. To keep it for later, hide it instead."
        confirmLabel="Delete package"
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
      />
    </div>
  );
}
