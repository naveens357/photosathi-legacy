"use client";
/**
 * Deliverables checklist on a booking (D-026, playbook §8): what the
 * creator promised, its due date and status. The creator moves work
 * forward; the hirer approves it or asks for changes with a reason.
 */
import {
  CheckCircle2,
  Circle,
  CircleDot,
  Eye,
  ListChecks,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge, Button, Card, ErrorText, Field, Input, Loading, Select } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Booking, Deliverable, DeliverableStatus } from "@/lib/types";

const STATUS_STYLE: Record<
  DeliverableStatus,
  { tone: "neutral" | "info" | "warning" | "success" | "brand"; icon: typeof Circle }
> = {
  todo: { tone: "neutral", icon: Circle },
  in_progress: { tone: "info", icon: CircleDot },
  in_review: { tone: "brand", icon: Eye },
  changes: { tone: "warning", icon: RotateCcw },
  approved: { tone: "success", icon: CheckCircle2 },
};

const WORK_STATUSES = ["confirmed", "delivered"];

/** One deliverable row with its status and the viewer's buttons. */
function Row({
  item,
  isProvider,
  canEdit,
  onChange,
}: {
  item: Deliverable;
  isProvider: boolean;
  canEdit: boolean;
  onChange: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const style = STATUS_STYLE[item.status];

  async function move(status: DeliverableStatus) {
    setBusy(status);
    setError(null);
    try {
      await api(`/api/v1/deliverables/${item.id}/move/`, {
        method: "POST",
        body: { status, feedback },
      });
      setAsking(false);
      setFeedback("");
      onChange();
    } catch (err) {
      const errors = fieldErrors(err);
      setError(errors.feedback ?? errors.status ?? errors.form);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    try {
      await api(`/api/v1/deliverables/${item.id}/`, { method: "DELETE" });
      onChange();
    } catch (err) {
      setError(fieldErrors(err).form ?? "We couldn't remove it.");
    }
  }

  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="type-body font-semibold">{item.title}</p>
          <p className="type-body-sm text-muted">
            {item.due_date ? `Due ${formatDate(item.due_date)}` : "No due date"}
            {item.assigned_name && ` · Assigned to ${item.assigned_name}`}
          </p>
        </div>
        <Badge tone={style.tone} icon={style.icon}>
          {item.status_label}
        </Badge>
      </div>
      {item.status === "changes" && item.feedback && (
        <p className="type-body-sm rounded-sm bg-warning-bg px-3 py-2 text-warning-text">
          Changes requested: “{item.feedback}”
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {item.moves
          .filter((option) => option.status !== "changes")
          .map((option) => (
            <Button
              key={option.status}
              size="sm"
              variant={option.status === "todo" ? "ghost" : "secondary"}
              loading={busy === option.status}
              onClick={() => move(option.status)}
            >
              {option.status === "approved"
                ? "Approve"
                : option.status === "in_review"
                  ? "Send for review"
                  : option.status === "in_progress"
                    ? "Start work"
                    : "Back to to-do"}
            </Button>
          ))}
        {item.moves.some((m) => m.status === "changes") && !asking && (
          <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => setAsking(true)}>
            Ask for changes
          </Button>
        )}
        {isProvider && canEdit && item.status !== "approved" && (
          <Button size="sm" variant="ghost" icon={Trash2} onClick={remove}>
            Remove
          </Button>
        )}
      </div>
      {asking && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Field label="What needs to change?" required>
              <Input
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                maxLength={500}
              />
            </Field>
          </div>
          <Button size="md" loading={busy === "changes"} onClick={() => move("changes")}>
            Send request
          </Button>
          <Button size="md" variant="ghost" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </div>
      )}
      <ErrorText message={error} />
    </li>
  );
}

export function DeliverablesPanel({ booking }: { booking: Booking }) {
  const [items, setItems] = useState<Deliverable[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [assigned, setAssigned] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const isProvider = booking.my_role === "creator";
  const canEdit = WORK_STATUSES.includes(booking.status);

  const load = useCallback(() => {
    api<Deliverable[]>(`/api/v1/bookings/${booking.id}/deliverables/`)
      .then(setItems)
      .catch(() => setErrors({ form: "We couldn't load deliverables. Refresh to try again." }));
  }, [booking.id]);
  useEffect(load, [load]);

  if (!["confirmed", "delivered", "completed"].includes(booking.status)) return null;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api(`/api/v1/bookings/${booking.id}/deliverables/`, {
        method: "POST",
        body: { title, due_date: due || null, assigned_to: assigned ? Number(assigned) : null },
      });
      setTitle("");
      setDue("");
      setAssigned("");
      setAdding(false);
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  const approved = items?.filter((item) => item.status === "approved").length ?? 0;
  const activeCrew = booking.crew.filter((c) => !["declined", "cancelled"].includes(c.status));

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="type-h3 flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-muted" aria-hidden />
            Deliverables
          </h2>
          <p className="type-body-sm text-muted">
            {items && items.length > 0
              ? `${approved} of ${items.length} approved`
              : isProvider
                ? "List what you'll deliver so the client can follow progress."
                : "The creator lists what they'll deliver here."}
          </p>
        </div>
        {isProvider && canEdit && !adding && (
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => setAdding(true)}>
            Add deliverable
          </Button>
        )}
      </div>
      {items && items.length > 0 && (
        <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden>
          <div
            className="h-full bg-brand"
            style={{ width: `${(approved / items.length) * 100}%` }}
          />
        </div>
      )}

      {adding && (
        <form onSubmit={add} className="space-y-4 rounded-sm border border-line p-4">
          <Field
            label="What will you deliver?"
            required
            hint="For example: 400 edited photos"
            error={errors.title}
          >
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={150}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Due date" error={errors.due_date}>
              <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
            {activeCrew.length > 0 && (
              <Field
                label="Assigned to"
                hint="Only your studio sees this."
                error={errors.assigned_to}
              >
                <Select value={assigned} onChange={(e) => setAssigned(e.target.value)}>
                  <option value="">Your studio</option>
                  {activeCrew.map((crew) => (
                    <option key={crew.id} value={crew.id}>
                      {crew.creator_name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <ErrorText message={errors.form ?? errors.status} />
          <div className="flex gap-2">
            <Button type="submit" loading={busy}>
              Add
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {items === null && !errors.form && <Loading />}
      {items && items.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <Row
              key={item.id}
              item={item}
              isProvider={isProvider}
              canEdit={canEdit}
              onChange={load}
            />
          ))}
        </ul>
      )}
      {!adding && <ErrorText message={errors.form} />}
    </Card>
  );
}
