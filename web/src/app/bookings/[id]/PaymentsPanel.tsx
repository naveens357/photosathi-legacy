"use client";
/**
 * Payment records on a booking (D-026): totals, the list of payments, and
 * a form to record one. One side records, the other confirms. No money
 * moves through PhotoSathi (D-010).
 */
import { CheckCircle2, CircleDashed, Plus, Trash2, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge, Button, Card, ErrorText, Field, Input, Loading, Select } from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { formatDate, formatNPR, PAYMENT_METHOD_LABEL, todayISO } from "@/lib/format";
import type { MoneyTotals, Payment, PaymentMethod } from "@/lib/types";

const MONEY_STATUSES = ["confirmed", "delivered", "completed"];

export function PaymentsPanel({
  bookingId,
  bookingStatus,
  otherName,
  onChange,
}: {
  bookingId: number;
  bookingStatus: string;
  otherName: string;
  onChange: () => void;
}) {
  const [data, setData] = useState<{ totals: MoneyTotals; payments: Payment[] } | null>(null);
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("esewa");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ totals: MoneyTotals; payments: Payment[] }>(`/api/v1/bookings/${bookingId}/payments/`)
      .then(setData)
      .catch(() => setErrors({ form: "We couldn't load payments. Refresh to try again." }));
  }, [bookingId]);
  useEffect(load, [load]);

  if (!MONEY_STATUSES.includes(bookingStatus)) return null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api(`/api/v1/bookings/${bookingId}/payments/`, {
        method: "POST",
        body: { amount_npr: Number(amount), method, paid_on: paidOn, note },
      });
      setAmount("");
      setNote("");
      setAdding(false);
      load();
      onChange();
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function act(path: string, httpMethod: "POST" | "DELETE") {
    setErrors({});
    try {
      await api(path, { method: httpMethod });
      load();
      onChange();
    } catch (err) {
      setErrors(fieldErrors(err));
    }
  }

  const totals = data?.totals;
  const paidShare = totals?.agreed
    ? Math.min(100, Math.round((totals.paid / totals.agreed) * 100))
    : 0;

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="type-h3 flex items-center gap-2">
            <Wallet className="h-5 w-5 text-muted" aria-hidden />
            Payments
          </h2>
          <p className="type-body-sm text-muted">
            A shared record. Payments are made outside PhotoSathi; {otherName} confirms what you
            record, and you confirm theirs.
          </p>
        </div>
        {!adding && (
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => setAdding(true)}>
            Record a payment
          </Button>
        )}
      </div>

      {!data && !errors.form && <Loading />}
      {totals && (
        <div>
          <dl className="grid grid-cols-3 gap-3 text-center">
            {[
              ["Agreed", totals.agreed],
              ["Paid", totals.paid],
              ["Left to pay", totals.balance],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-sm bg-sunken p-3">
                <dt className="type-body-sm text-muted">{label}</dt>
                <dd className="type-body font-semibold tabular-nums">
                  {formatNPR(value as number)}
                </dd>
              </div>
            ))}
          </dl>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-valuenow={paidShare}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Share of agreed price paid"
          >
            <div className="h-full bg-brand" style={{ width: `${paidShare}%` }} />
          </div>
          {totals.paid !== totals.confirmed && (
            <p className="type-body-sm mt-2 text-muted">
              {formatNPR(totals.paid - totals.confirmed)} is waiting for confirmation.
            </p>
          )}
        </div>
      )}

      {adding && (
        <form onSubmit={save} className="space-y-4 rounded-sm border border-line p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Amount in NPR" required error={errors.amount_npr}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="Paid by" error={errors.method}>
              <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date paid" required error={errors.paid_on}>
              <Input
                type="date"
                required
                max={todayISO()}
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Note" hint="For example: advance, or the eSewa transaction ID.">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          </Field>
          <ErrorText message={errors.form ?? errors.status} />
          <div className="flex gap-2">
            <Button type="submit" loading={busy}>
              Save payment
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {data && data.payments.length === 0 && !adding && (
        <p className="type-body text-muted">No payments recorded yet.</p>
      )}
      {data && data.payments.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {data.payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="type-body font-semibold tabular-nums">
                  {formatNPR(payment.amount_npr)}
                  <span className="type-body-sm font-normal text-muted">
                    {" "}
                    · {PAYMENT_METHOD_LABEL[payment.method]} · {formatDate(payment.paid_on)}
                  </span>
                </p>
                <p className="type-body-sm text-muted">
                  Recorded by {payment.recorded_by_me ? "you" : payment.recorded_by_name}
                  {payment.note && ` · ${payment.note}`}
                </p>
              </div>
              {payment.confirmed ? (
                <Badge tone="success" icon={CheckCircle2}>
                  Confirmed
                </Badge>
              ) : (
                <Badge tone="warning" icon={CircleDashed}>
                  Waiting for confirmation
                </Badge>
              )}
              {!payment.confirmed && !payment.recorded_by_me && (
                <Button
                  size="sm"
                  onClick={() => act(`/api/v1/payments/${payment.id}/confirm/`, "POST")}
                >
                  Confirm received
                </Button>
              )}
              {!payment.confirmed && payment.recorded_by_me && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Trash2}
                  onClick={() => act(`/api/v1/payments/${payment.id}/`, "DELETE")}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!adding && <ErrorText message={errors.form} />}
    </Card>
  );
}
