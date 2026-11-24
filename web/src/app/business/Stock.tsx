"use client";
/**
 * Stock (D-078): albums, frames, print paper, pen drives and the like.
 * Buying adds stock and records the money spent; using stock on a job
 * charges its cost to that job; corrections fix counts. Items at or
 * below their reorder level are flagged.
 */
import { Boxes, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";

import { Dialog } from "@/components/Dialog";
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
import { type Job, STOCK_CATEGORY_LABEL, type StockItem, type StockReason } from "@/lib/business";
import type { Paginated } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { money, Table } from "./bits";

function NewItem({ onSaved }: { onSaved: () => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("album");
  const [unit, setUnit] = useState("pcs");
  const [lowAt, setLowAt] = useState("2");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    try {
      await api("/api/v1/business/stock/", {
        method: "POST",
        body: { name, category, unit, low_at: Number(lowAt) || 0, quantity: 0 },
      });
      setName("");
      onSaved();
    } catch (error) {
      setErrors(fieldErrors(error));
    }
  }

  return (
    <form
      onSubmit={submit}
      className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
    >
      <Field label="Item" error={errors.name}>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={120}
          placeholder="e.g. 12x36 leather album"
        />
      </Field>
      <Field label="Kind">
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          {Object.entries(STOCK_CATEGORY_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Unit">
        <Input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} />
      </Field>
      <Field label="Warn at" hint="Reorder level">
        <Input type="number" min={0} value={lowAt} onChange={(e) => setLowAt(e.target.value)} />
      </Field>
      <Button type="submit" icon={Plus}>
        Add item
      </Button>
      <div className="sm:col-span-2 lg:col-span-5">
        <ErrorText message={errors.form} />
      </div>
    </form>
  );
}

function MoveForm({ item, jobs, onDone }: { item: StockItem; jobs: Job[]; onDone: () => void }) {
  const [reason, setReason] = useState<StockReason>("purchase");
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState(item.unit_cost_npr ? String(item.unit_cost_npr) : "");
  const [job, setJob] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    const count = Number(quantity);
    try {
      await api(`/api/v1/business/stock/${item.id}/move/`, {
        method: "POST",
        body: {
          reason,
          // A correction is a signed change: -2 for two damaged frames.
          ...(reason === "adjust" ? { change: count } : { quantity: count }),
          ...(reason === "purchase" && unitCost ? { unit_cost_npr: Number(unitCost) } : {}),
          job: reason === "used" && job ? Number(job) : null,
          note,
        },
      });
      onDone();
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="type-body">
        In stock:{" "}
        <strong>
          {item.quantity} {item.unit}
        </strong>
      </p>
      <Field label="What happened">
        <Select value={reason} onChange={(e) => setReason(e.target.value as StockReason)}>
          <option value="purchase">Bought more</option>
          <option value="used">Used on a job</option>
          <option value="adjust">Correction (count, damage, loss)</option>
        </Select>
      </Field>
      <Field
        label={reason === "adjust" ? "Change (+ or −)" : "How many"}
        hint={reason === "adjust" ? "e.g. -2 for two damaged, 3 for three found." : undefined}
        error={errors.quantity ?? errors.change}
      >
        <Input
          type="number"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          required
        />
      </Field>
      {reason === "purchase" && (
        <Field
          label="Cost per unit (NPR)"
          hint="Also recorded as money out."
          error={errors.unit_cost_npr}
        >
          <Input
            type="number"
            min={0}
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
          />
        </Field>
      )}
      {reason === "used" && (
        <Field label="Job" hint="Its cost is added to the job's costs." error={errors.job}>
          <Select value={job} onChange={(e) => setJob(e.target.value)}>
            <option value="">No job</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Note">
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </Field>
      <ErrorText message={errors.form} />
      <Button type="submit" loading={busy}>
        Save
      </Button>
    </form>
  );
}

export function Stock() {
  const items = useApiData<Paginated<StockItem>>("/api/v1/business/stock/");
  const jobs = useApiData<Paginated<Job>>("/api/v1/business/jobs/");
  const [moving, setMoving] = useState<StockItem | null>(null);

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="type-h3 mb-4">Add a stock item</h2>
        <NewItem onSaved={items.reload} />
      </Card>
      <ErrorText message={items.error} />
      {!items.data ? (
        <Loading />
      ) : items.data.results.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No stock yet"
          text="Add albums, frames and other things you keep in stock."
        />
      ) : (
        <Table head={["Item", "Kind", "In stock", "Cost each", "Value", ""]}>
          {items.data.results.map((item) => (
            <tr key={item.id}>
              <td className="px-3 py-2 font-semibold">{item.name}</td>
              <td className="px-3 py-2">{STOCK_CATEGORY_LABEL[item.category] ?? item.category}</td>
              <td className="px-3 py-2 tabular-nums">
                {item.quantity} {item.unit} {item.is_low && <Badge tone="warning">Low</Badge>}
              </td>
              <td className="px-3 py-2 tabular-nums">{money(item.unit_cost_npr)}</td>
              <td className="px-3 py-2 tabular-nums">
                {money(item.unit_cost_npr * item.quantity)}
              </td>
              <td className="px-3 py-2">
                <Button variant="outline" onClick={() => setMoving(item)}>
                  Update
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Dialog
        open={moving !== null}
        onClose={() => setMoving(null)}
        title={moving ? `Update ${moving.name}` : ""}
      >
        {moving && (
          <MoveForm
            key={moving.id}
            item={moving}
            jobs={jobs.data?.results ?? []}
            onDone={() => {
              setMoving(null);
              items.reload();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
