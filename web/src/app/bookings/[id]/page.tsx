"use client";
/**
 * One booking: details, progress, the buttons the viewer may press right
 * now (from the API's `actions`, D-018), delivery link (D-007) and the
 * review form after completion (D-009).
 */
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Button,
  Card,
  Container,
  ErrorText,
  Field,
  Input,
  SuccessText,
  Textarea,
} from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { formatDate, formatNPR } from "@/lib/format";
import type { Booking, BookingAction, Conversation } from "@/lib/types";

const STEPS = ["requested", "confirmed", "delivered", "completed"] as const;

/** Horizontal progress bar: Requested -> Confirmed -> Delivered -> Completed. */
function Progress({ booking }: { booking: Booking }) {
  if (booking.status === "declined" || booking.status === "cancelled") {
    return <p className="text-sm text-muted">This booking was {booking.status}.</p>;
  }
  const current =
    booking.status === "countered" ? 0 : STEPS.indexOf(booking.status as (typeof STEPS)[number]);
  return (
    <ol className="grid grid-cols-4 gap-2">
      {STEPS.map((step, index) => (
        <li key={step}>
          <div
            className={`h-1.5 rounded-full ${index <= current ? "bg-brand-500" : "bg-stone-200"}`}
          />
          <p
            className={`mt-1 text-xs capitalize ${index <= current ? "font-medium" : "text-muted"}`}
          >
            {step}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Buttons for each allowed action, with an inline form when input is needed. */
function ActionPanel({ booking, onChange }: { booking: Booking; onChange: (b: Booking) => void }) {
  const [form, setForm] = useState<"counter" | "deliver" | null>(null);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: string, body: object = {}) {
    if (action === "cancel" && !window.confirm("Cancel this booking? This can't be undone."))
      return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api<Booking>(`/api/v1/bookings/${booking.id}/${action}/`, {
        method: "POST",
        body,
      });
      setForm(null);
      onChange(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function press(action: BookingAction) {
    if (action.action === "counter" || action.action === "deliver") setForm(action.action);
    else run(action.action);
  }

  if (booking.actions.length === 0) return null;
  return (
    <Card className="space-y-3 border-brand-100 bg-brand-50/40">
      <h2 className="font-semibold">Your next step</h2>
      {!form && (
        <div className="flex flex-wrap gap-2">
          {booking.actions.map((action) => (
            <Button
              key={action.action}
              disabled={busy}
              variant={
                action.action === "cancel" || action.action.startsWith("decline")
                  ? "danger"
                  : "primary"
              }
              onClick={() => press(action)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
      {form === "counter" && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run("counter", { counter_price_npr: Number(price), counter_note: note });
          }}
        >
          <Field label="Your price (NPR)">
            <Input
              type="number"
              min={1}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </Field>
          <Field label="Note to the client">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Includes a second shooter"
            />
          </Field>
          <div className="flex gap-2">
            <Button disabled={busy}>Send counter-offer</Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              Back
            </Button>
          </div>
        </form>
      )}
      {form === "deliver" && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run("deliver", { delivery_link: link, delivery_note: note });
          }}
        >
          <Field
            label="Delivery link"
            hint="Google Drive, Dropbox or OneDrive folder link (https)."
          >
            <Input
              type="url"
              required
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/…"
            />
          </Field>
          <Field label="Note">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. 420 edited photos + highlight film"
            />
          </Field>
          <div className="flex gap-2">
            <Button disabled={busy}>Deliver work</Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              Back
            </Button>
          </div>
        </form>
      )}
      <ErrorText message={error} />
    </Card>
  );
}

/** Star picker + written reason, shown to the client after completion (D-009). */
function ReviewForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Review {booking.creator_name}</h2>
      <p className="text-sm text-muted">
        Your review appears with a “Verified booking” label. Explain your rating so other clients
        can learn from it.
      </p>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(`/api/v1/bookings/${booking.id}/review/`, {
              method: "POST",
              body: { rating, comment },
            });
            onDone();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Could not save the review.");
          }
        }}
      >
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              type="button"
              key={star}
              role="radio"
              aria-checked={rating === star}
              aria-label={`${star} star${star > 1 ? "s" : ""}`}
              onClick={() => setRating(star)}
              className={`text-3xl ${star <= rating ? "text-gold-500" : "text-stone-300"}`}
            >
              ★
            </button>
          ))}
        </div>
        <Field label="Why this rating?" hint={`${comment.trim().length}/30 characters minimum`}>
          <Textarea
            rows={4}
            required
            minLength={30}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </Field>
        <ErrorText message={error} />
        <Button disabled={comment.trim().length < 30}>Post review</Button>
      </form>
    </Card>
  );
}

function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  const load = useCallback(() => {
    api<Booking>(`/api/v1/bookings/${id}/`)
      .then(setBooking)
      .catch(() => setNotFound(true));
  }, [id]);
  useEffect(load, [load]);

  if (notFound)
    return <Container className="py-16 text-center text-muted">Booking not found.</Container>;
  if (!booking) return <Container className="py-16 text-center text-muted">Loading…</Container>;

  const otherName = booking.my_role === "client" ? booking.creator_name : booking.client_name;

  async function messageOtherSide() {
    if (!booking) return;
    if (booking.my_role === "client") {
      const conversation = await api<Conversation>("/api/v1/conversations/", {
        method: "POST",
        body: { creator: booking.creator },
      });
      router.push(`/messages?c=${conversation.id}`);
    } else {
      router.push("/messages");
    }
  }

  return (
    <Container className="grid gap-6 py-8 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/bookings" className="text-sm text-muted hover:underline">
            ← My bookings
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">
            Booking #{booking.id} with {otherName}
          </h1>
          <StatusBadge status={booking.status} />
        </div>
        <Progress booking={booking} />

        <ActionPanel booking={booking} onChange={setBooking} />

        {booking.status === "countered" && (
          <Card className="border-amber-200 bg-amber-50">
            <p className="font-semibold">Counter-offer: {formatNPR(booking.counter_price_npr)}</p>
            {booking.counter_note && <p className="text-sm">{booking.counter_note}</p>}
          </Card>
        )}

        {booking.delivery_link && (
          <Card className="space-y-2 border-emerald-200 bg-emerald-50">
            <h2 className="font-semibold">
              {booking.my_role === "client"
                ? "Your photos & videos are ready"
                : "Work delivered to the client"}
            </h2>
            {booking.delivery_note && <p className="text-sm">{booking.delivery_note}</p>}
            <a
              href={booking.delivery_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block break-all text-sm font-medium text-emerald-800 underline"
            >
              {booking.delivery_link}
            </a>
            {booking.my_role === "client" && booking.status === "delivered" && (
              <p className="text-sm text-muted">
                Open the link, then press “Confirm received” above.
              </p>
            )}
          </Card>
        )}

        {booking.my_role === "client" &&
          booking.status === "completed" &&
          !booking.has_review &&
          !reviewed && <ReviewForm booking={booking} onDone={() => setReviewed(true)} />}
        {(reviewed || booking.has_review) && (
          <SuccessText message="Thanks! Your review is on the creator's profile." />
        )}
      </div>

      <aside className="space-y-4">
        <Card className="space-y-3 text-sm">
          <div>
            <p className="text-muted">Package</p>
            <p className="font-medium">{booking.package_title ?? "Custom request"}</p>
          </div>
          <div>
            <p className="text-muted">Shoot date</p>
            <p className="font-medium">{formatDate(booking.event_date)}</p>
          </div>
          <div>
            <p className="text-muted">Where</p>
            <p className="font-medium">
              {booking.event_location}, {booking.event_district}
            </p>
          </div>
          <div>
            <p className="text-muted">Offered price</p>
            <p className="font-medium">{formatNPR(booking.offered_price_npr)}</p>
          </div>
          {booking.agreed_price_npr !== null && (
            <div>
              <p className="text-muted">Agreed price</p>
              <p className="text-lg font-bold">{formatNPR(booking.agreed_price_npr)}</p>
            </div>
          )}
          {booking.details && (
            <div>
              <p className="text-muted">Details</p>
              <p className="whitespace-pre-line">{booking.details}</p>
            </div>
          )}
          <p className="text-xs text-muted">Requested {formatDate(booking.created_at)}</p>
        </Card>
        <Button variant="secondary" className="w-full" onClick={messageOtherSide}>
          Message {otherName.split(" ")[0]}
        </Button>
        {booking.my_role === "client" && (
          <Link
            href={`/creators/${booking.creator}`}
            className="block text-center text-sm text-brand-600 hover:underline"
          >
            View creator profile
          </Link>
        )}
      </aside>
    </Container>
  );
}

export default function BookingPage() {
  return <RequireUser>{() => <BookingDetail />}</RequireUser>;
}
