"use client";
/**
 * Package manager: add, hide/show and delete NPR packages (README §3,
 * MVP item 4).
 */
import { useEffect, useState } from "react";

import { Badge, Button, Card, ErrorText, Field, Input, Select, Textarea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { formatNPR, RATE_LABEL } from "@/lib/format";
import type { Category, Choices, Package, Paginated, RateType } from "@/lib/types";

const EMPTY = {
  title: "",
  description: "",
  category: "",
  price_npr: "",
  rate_type: "package" as RateType,
};

export function PackagesEditor({
  categories,
  choices,
}: {
  categories: Category[];
  choices: Choices;
}) {
  const [packages, setPackages] = useState<Package[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<Paginated<Package>>("/api/v1/creators/me/packages/").then((page) =>
      setPackages(page.results),
    );
  useEffect(() => {
    load();
  }, []);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api("/api/v1/creators/me/packages/", {
        method: "POST",
        body: { ...form, price_npr: Number(form.price_npr), category: form.category || null },
      });
      setForm(EMPTY);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add the package.");
    }
  }

  async function toggleActive(pkg: Package) {
    await api(`/api/v1/creators/me/packages/${pkg.id}/`, {
      method: "PATCH",
      body: { is_active: !pkg.is_active },
    });
    load();
  }

  async function remove(pkg: Package) {
    if (!window.confirm(`Delete “${pkg.title}”? Old bookings keep their details.`)) return;
    await api(`/api/v1/creators/me/packages/${pkg.id}/`, { method: "DELETE" });
    load();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        {packages.length === 0 && (
          <p className="text-sm text-muted">No packages yet. Add your first one.</p>
        )}
        {packages.map((pkg) => (
          <Card
            key={pkg.id}
            className={`flex flex-wrap items-start gap-4 ${pkg.is_active ? "" : "opacity-60"}`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{pkg.title}</h3>
                {pkg.category_name && <Badge tone="brand">{pkg.category_name}</Badge>}
                {!pkg.is_active && <Badge>Hidden</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted">{pkg.description}</p>
            </div>
            <p className="font-bold">
              {formatNPR(pkg.price_npr)}{" "}
              <span className="text-sm font-normal text-muted">{RATE_LABEL[pkg.rate_type]}</span>
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => toggleActive(pkg)}>
                {pkg.is_active ? "Hide" : "Show"}
              </Button>
              <Button variant="danger" onClick={() => remove(pkg)}>
                Delete
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Card>
        <form className="space-y-3" onSubmit={add}>
          <h2 className="font-semibold">Add a package</h2>
          <Field label="Title">
            <Input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Full-day wedding"
            />
          </Field>
          <Field label="What's included">
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <Field label="Shoot type">
            <Select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="">Any</option>
              {categories.map((category) => (
                <option key={category.id} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price (NPR)">
              <Input
                type="number"
                min={1}
                required
                value={form.price_npr}
                onChange={(e) => setForm({ ...form, price_npr: e.target.value })}
              />
            </Field>
            <Field label="Charged">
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
          <ErrorText message={error} />
          <Button className="w-full">Add package</Button>
        </form>
      </Card>
    </div>
  );
}
