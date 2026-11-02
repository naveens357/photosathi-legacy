"use client";
/**
 * One booking: what its status means right now, the buttons the viewer may
 * press (from the API's `actions`, D-018), the delivery link (D-007) and
 * the review form after completion (D-009).
 *
 * Every status is explained in words, so neither side has to guess whether
 * a booking is final (playbook §8). A booking made for a project links back
 * to it, with the person's role there (D-044).
 */
import { ArrowLeft, ExternalLink, FolderKanban, MessageSquare, SearchX, Star } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/Dialog";
import { RequireUser } from "@/components/RequireUser";
import { BookingTimeline } from "@/components/BookingTimeline";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Loading,
  Price,
  Select,
  SuccessText,
  Textarea,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { formatDate, formatNPR, PROJECT_ROLE_LABEL } from "@/lib/format";
import { clearDraft, useDraft } from "@/lib/draft";
import { formatDateBoth, formatDays } from "@/lib/nepaliDate";

import { ReportButton } from "../../creators/[id]/CreatorActions";
import type { Booking, BookingAction, Conversation } from "@/lib/types";

import { CrewPanel } from "./CrewPanel";
import { DeliverablesPanel } from "./DeliverablesPanel";
import { PaymentsPanel } from "./PaymentsPanel";

/** Plain-language meaning of the current status for this viewer. */
function statusExplanation(booking: Booking): { title: string; text: string } {
  const client = booking.my_role === "client";
  const other = client ? booking.creator_name : booking.client_name;
  const today = new Date().toISOString().slice(0, 10);
  switch (booking.status) {
    case "requested":
      return client
        ? {
            title: "Request sent",
            text: `Waiting for ${other} to respond. Nothing is confirmed yet.`,
          }
        : {
            title: "New request",
            text: `${other} wants to book you. Accept, decline or suggest another price.`,
          };
    case "countered":
      return client
        ? {
            title: "Counter-offer received",
            text: `${other} suggested ${formatNPR(booking.counter_price_npr)}. Accept to confirm the booking, or decline it.`,
          }
        : {
            title: "Counter-offer sent",
            text: `Waiting for ${other} to accept or decline your price.`,
          };
    case "confirmed":
      if (client) {
        return {
          title: "Booking confirmed",
          text: `${other} will shoot on ${formatDays(booking.event_dates, booking.event_date)} for ${formatNPR(booking.agreed_price_npr)}. After the shoot, they'll share your files here.`,
        };
      }
      return {
        title: "Booking confirmed",
        text:
          // D-068: delivery opens after the last shoot day.
          (booking.event_dates.at(-1) ?? booking.event_date) > today
            ? `Shoot on ${formatDays(booking.event_dates, booking.event_date)}. You can deliver the files here once the shoot date has passed.`
            : "Share the finished files as a Google Drive, Dropbox or OneDrive link.",
      };
    case "delivered":
      return client
        ? {
            title: "Work delivered",
            text: "Open the link and check your files. Then confirm you've received them.",
          }
        : {
            title: "Work delivered",
            text: `Waiting for ${other} to confirm they received the files.`,
          };
    case "completed":
      return client
        ? {
            title: "Completed",
            text: "Thanks for booking through PhotoSathi. You can now review this creator.",
          }
        : { title: "Completed", text: "The client confirmed they received your work." };
    case "declined":
      return { title: "Declined", text: "This booking won't go ahead. No payment was involved." };
    case "cancelled":
      return { title: "Cancelled", text: "This booking was cancelled before delivery." };
  }
}

/** Words for the confirmation dialog of each consequential action. */
const CONFIRM: Record<string, { title: string; body: string; label: string }> = {
  cancel: {
    title: "Cancel this booking?",
    body: "The other person is told straight away and the booking can't be reopened. Agree any refund of an advance between you in chat.",
    label: "Cancel booking",
  },
  decline: {
    title: "Decline this request?",
    body: "The client is told you can't take this booking. You can't undo this.",
    label: "Decline request",
  },
  decline_counter: {
    title: "Decline the counter-offer?",
    body: "The booking ends. You can send a new request later if you change your mind.",
    label: "Decline offer",
  },
};

/** Buttons for each allowed action, with inline forms where input is needed. */
function ActionPanel({ booking, onChange }: { booking: Booking; onChange: (b: Booking) => void }) {
  const [form, setForm] = useState<"counter" | "deliver" | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function run(action: string, body: object = {}) {
    setBusy(action);
    setErrors({});
    try {
      const updated = await api<Booking>(`/api/v1/bookings/${booking.id}/${action}/`, {
        method: "POST",
        body,
      });
      setForm(null);
      onChange(updated);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(null);
    }
  }

  function press(action: BookingAction) {
    if (action.action === "counter" || action.action === "deliver") setForm(action.action);
    else if (CONFIRM[action.action]) setConfirming(action.action);
    else run(action.action);
  }

  if (booking.actions.length === 0) return null;
  const pending = confirming ? CONFIRM[confirming] : null;

  return (
    <div className="space-y-4">
      {!form && (
        <div className="flex flex-wrap gap-2">
          {booking.actions.map((action) => (
            <Button
              key={action.action}
              loading={busy === action.action}
              disabled={busy !== null}
              variant={CONFIRM[action.action] ? "danger" : "primary"}
              onClick={() => press(action)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
      {form === "counter" && (
        <form
          className="max-w-md space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run("counter", { counter_price_npr: Number(price), counter_note: note });
          }}
        >
          <Field label="Your price in NPR" required error={errors.counter_price_npr}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </Field>
          <Field label="Why this price?" hint="For example: includes a second shooter and a drone.">
            <Input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" loading={busy === "counter"}>
              Send counter-offer
            </Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              Back
            </Button>
          </div>
        </form>
      )}
      {form === "deliver" && (
        <form
          className="max-w-lg space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run("deliver", { delivery_link: link, delivery_note: note });
          }}
        >
          <Field
            label="Link to the finished files"
            required
            hint="A shared Google Drive, Dropbox or OneDrive folder (starting with https://)."
            error={errors.delivery_link}
          >
            <Input type="url" required value={link} onChange={(e) => setLink(e.target.value)} />
          </Field>
          <Field
            label="Note to the client"
            hint="For example: 420 edited photos and a 5-minute highlight film."
          >
            <Input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" loading={busy === "deliver"}>
              Deliver work
            </Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              Back
            </Button>
          </div>
        </form>
      )}
      <ErrorText message={errors.form ?? errors.status} />
      {pending && confirming && (
        <ConfirmDialog
          open
          title={pending.title}
          body={pending.body}
          confirmLabel={pending.label}
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const action = confirming;
            setConfirming(null);
            run(action);
          }}
        />
      )}
    </div>
  );
}

/** Star picker + written reason, shown to the client after completion (D-009). */
function ReviewForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  // Optional part ratings (D-062); "" = not rated.
  const [parts, setParts] = useState({ quality: "", communication: "", punctuality: "" });
  // D-065: a long review isn't lost if the tab closes before posting.
  const draftKey = `review:${booking.id}`;
  useDraft(draftKey, { comment }, (saved) => setComment(saved.comment ?? ""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const length = comment.trim().length;

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="type-h3">Review {booking.creator_name}</h2>
        <p className="type-body mt-1 text-muted">
          Your review shows on their profile with a “Completed booking” label.
        </p>
      </div>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErrors({});
          try {
            await api(`/api/v1/bookings/${booking.id}/review/`, {
              method: "POST",
              body: {
                rating,
                comment,
                ...Object.fromEntries(
                  Object.entries(parts)
                    .filter(([, value]) => value)
                    .map(([key, value]) => [key, Number(value)]),
                ),
              },
            });
            clearDraft(draftKey);
            onDone();
          } catch (err) {
            setErrors(fieldErrors(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset>
          <legend className="type-body-sm mb-1 font-medium">Rating (required)</legend>
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                type="button"
                key={star}
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} star${star > 1 ? "s" : ""}`}
                onClick={() => setRating(star)}
                className="grid h-11 w-11 place-items-center rounded-sm hover:bg-sunken"
              >
                <Star
                  aria-hidden
                  className={`h-7 w-7 ${star <= rating ? "fill-accent text-accent" : "text-line-strong"}`}
                />
              </button>
            ))}
          </div>
          {errors.rating && <p className="type-body-sm text-danger-text">{errors.rating}</p>}
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="type-body-sm font-medium">More detail (optional)</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["quality", "Quality of work"],
                ["communication", "Communication"],
                ["punctuality", "On time"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label} error={errors[key]}>
                <Select
                  value={parts[key]}
                  onChange={(e) => setParts({ ...parts, [key]: e.target.value })}
                >
                  <option value="">Not rated</option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} star{n > 1 ? "s" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
          </div>
        </fieldset>
        <Field
          label="Why this rating?"
          required
          hint={`At least 30 characters so other clients can learn from it (${length}/30).`}
          error={errors.comment}
        >
          <Textarea
            rows={4}
            required
            minLength={30}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </Field>
        <ErrorText message={errors.form} />
        <Button type="submit" loading={busy} disabled={rating === 0 || length < 30}>
          Post review
        </Button>
        {(rating === 0 || length < 30) && (
          <p className="type-body-sm text-muted">
            Choose a rating and write at least 30 characters to post.
          </p>
        )}
      </form>
    </Card>
  );
}

function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [missing, setMissing] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  const load = useCallback(() => {
    api<Booking>(`/api/v1/bookings/${id}/`)
      .then(setBooking)
      .catch(() => setMissing(true));
  }, [id]);
  useEffect(load, [load]);

  if (missing) {
    return (
      <Container className="py-16">
        <EmptyState
          icon={SearchX}
          title="Booking not found"
          text="It may belong to another account, or the link is wrong."
          action={<ButtonLink href="/bookings">Back to bookings</ButtonLink>}
        />
      </Container>
    );
  }
  if (!booking) return <Loading />;

  const otherName = booking.my_role === "client" ? booking.creator_name : booking.client_name;
  const explanation = statusExplanation(booking);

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
    <Container className="py-8">
      <Link
        href="/bookings"
        className="type-body-sm inline-flex min-h-10 items-center gap-1 text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        All bookings
      </Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-h1">Booking with {otherName}</h1>
        <StatusBadge status={booking.status} />
      </div>
      {booking.hired_by_studio && (
        <p className="type-body mt-2 text-muted">
          {booking.my_role === "creator"
            ? `Freelance job: ${booking.client_name} hired you as crew.`
            : `Freelance booking${booking.for_booking_label ? ` for your client job (${booking.for_booking_label})` : ""}.`}
        </p>
      )}
      {booking.project && (
        <p className="type-body mt-2 flex flex-wrap items-center gap-x-1.5 text-muted">
          <FolderKanban className="h-4 w-4 shrink-0" aria-hidden />
          Part of project:
          <Link
            href={`/projects/${booking.project}`}
            className="font-semibold break-words text-brand-text hover:underline"
          >
            {booking.project_title}
          </Link>
          {booking.project_role && <span>· {PROJECT_ROLE_LABEL[booking.project_role]}</span>}
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-8">
          {/* D-064: steps with ticks; shows where a declined or cancelled booking stopped. */}
          <BookingTimeline status={booking.status} confirmedAt={booking.confirmed_at} />
          <section className="space-y-4" aria-labelledby="status-heading">
            <div>
              <h2 id="status-heading" className="type-h3">
                {explanation.title}
              </h2>
              <p className="type-body prose-width mt-1 text-muted">{explanation.text}</p>
            </div>
            {booking.status === "countered" && booking.counter_note && (
              <Alert
                tone="warning"
                title={`Counter-offer: ${formatNPR(booking.counter_price_npr)}`}
              >
                “{booking.counter_note}”
              </Alert>
            )}
            <ActionPanel booking={booking} onChange={setBooking} />
          </section>

          {booking.delivery_link && (
            <Card className="space-y-2">
              <h2 className="type-h3">
                {booking.my_role === "client" ? "Your files" : "Files you delivered"}
              </h2>
              {booking.delivery_note && <p className="type-body">{booking.delivery_note}</p>}
              <a
                href={booking.delivery_link}
                target="_blank"
                rel="noopener noreferrer"
                className="type-body inline-flex items-center gap-1.5 break-all font-semibold text-brand-text hover:underline"
              >
                Open delivery folder
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              <p className="type-body-sm break-all text-muted">{booking.delivery_link}</p>
            </Card>
          )}

          <DeliverablesPanel booking={booking} />
          <PaymentsPanel
            bookingId={booking.id}
            bookingStatus={booking.status}
            otherName={otherName.split(" ")[0]}
            onChange={load}
          />
          {booking.my_role === "creator" && !booking.hired_by_studio && booking.crew && (
            <CrewPanel booking={booking} />
          )}

          {booking.my_role === "client" &&
            booking.status === "completed" &&
            !booking.has_review &&
            !reviewed && <ReviewForm booking={booking} onDone={() => setReviewed(true)} />}
          {(reviewed || booking.has_review) && booking.my_role === "client" && (
            <SuccessText message="Thanks. Your review is on the creator's profile." />
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <h2 className="type-h4 mb-4">Booking details</h2>
            <dl className="space-y-3">
              {[
                ["Package", booking.package_title ?? "Custom request"],
                ...(booking.is_quote
                  ? [
                      ["Request type", "Price request: the client asked a few creators"] as [
                        string,
                        string,
                      ],
                    ]
                  : []),
                // D-068: every day of a multi-day job, in AD and BS.
                booking.event_dates.length > 1
                  ? [
                      "Shoot days",
                      booking.event_dates.map((day) => formatDateBoth(day)).join(" · "),
                    ]
                  : ["Shoot date", formatDays(booking.event_dates, booking.event_date)],
                ...(booking.cancellation_text
                  ? [["If cancelled", booking.cancellation_text] as [string, string]]
                  : []),
                ["Where", `${booking.event_location}, ${booking.event_district}`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="type-body-sm text-muted">{label}</dt>
                  <dd className="type-body">{value}</dd>
                </div>
              ))}
              <div>
                <dt className="type-body-sm text-muted">Client&apos;s offer</dt>
                <dd>
                  <Price amount={booking.offered_price_npr} />
                </dd>
              </div>
              {booking.agreed_price_npr !== null && (
                <div>
                  <dt className="type-body-sm text-muted">Agreed price</dt>
                  <dd>
                    <Price amount={booking.agreed_price_npr} size="lg" />
                  </dd>
                </div>
              )}
              {booking.details && (
                <div>
                  <dt className="type-body-sm text-muted">Details</dt>
                  <dd className="type-body whitespace-pre-line">{booking.details}</dd>
                </div>
              )}
            </dl>
            <p className="type-body-sm mt-4 border-t border-line pt-3 text-muted">
              Requested {formatDate(booking.created_at)}. Payments aren&apos;t handled by PhotoSathi
              yet; agree any advance in chat.
            </p>
          </Card>
          <Button
            variant="secondary"
            icon={MessageSquare}
            className="w-full"
            onClick={messageOtherSide}
          >
            Message {otherName.split(" ")[0]}
          </Button>
          {booking.my_role === "client" && (
            <ButtonLink href={`/creators/${booking.creator}`} variant="ghost" className="w-full">
              View creator profile
            </ButtonLink>
          )}
          {/* D-062: a problem with this booking goes to the admins. */}
          <div className="text-center">
            <ReportButton
              target={{ booking: booking.id }}
              label="Report a problem with this booking"
            />
          </div>
        </aside>
      </div>
    </Container>
  );
}

export default function BookingPage() {
  return <RequireUser>{() => <BookingDetail />}</RequireUser>;
}
