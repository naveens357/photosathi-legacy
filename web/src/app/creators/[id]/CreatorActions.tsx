"use client";
/**
 * The interactive side of a profile: Message, Book (request form) and
 * Report. What's shown depends on who is signed in.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  Button,
  ButtonLink,
  ErrorText,
  Field,
  Input,
  Select,
  SuccessText,
  Textarea,
} from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatNPR, RATE_LABEL, tomorrowISO } from "@/lib/format";
import type { Booking, Choices, Conversation, CreatorDetail } from "@/lib/types";

const REASONS = [
  ["fake", "Fake or stolen work"],
  ["scam", "Scam or payment problem"],
  ["harassment", "Harassment or abuse"],
  ["inappropriate", "Inappropriate content"],
  ["other", "Something else"],
];

/** Small "Report" link + form for a creator or a review (D-020). */
function ReportForm({ target }: { target: { creator: number } | { review: number } }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("fake");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;
  if (done) return <span className="text-xs text-muted">Reported. Thank you.</span>;
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-xs text-muted hover:text-red-700 hover:underline"
      >
        Report
      </button>
    );
  }
  return (
    <form
      className="w-full space-y-2 rounded-lg border border-line p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        try {
          await api("/api/v1/reports/", { method: "POST", body: { ...target, reason, details } });
          setDone(true);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not send report.");
        }
      }}
    >
      <Select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason">
        {REASONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Textarea
        rows={2}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        placeholder="What happened? (optional)"
      />
      <ErrorText message={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="danger">
          Send report
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Booking request form for clients (README §3, booking flow). */
function BookingForm({ creator, choices }: { creator: CreatorDetail; choices: Choices | null }) {
  const router = useRouter();
  const [packageId, setPackageId] = useState(String(creator.packages[0]?.id ?? ""));
  const [eventDate, setEventDate] = useState("");
  const [district, setDistrict] = useState(creator.district || "Kathmandu");
  const [location, setLocation] = useState("");
  const [details, setDetails] = useState("");
  const [offer, setOffer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const chosen = creator.packages.find((pkg) => String(pkg.id) === packageId);

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSending(true);
        setError(null);
        try {
          const booking = await api<Booking>("/api/v1/bookings/", {
            method: "POST",
            body: {
              creator: creator.id,
              package: packageId ? Number(packageId) : null,
              event_date: eventDate,
              event_district: district,
              event_location: location,
              details,
              ...(offer ? { offered_price_npr: Number(offer) } : {}),
            },
          });
          router.push(`/bookings/${booking.id}`);
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Could not send the request.");
          setSending(false);
        }
      }}
    >
      <Field label="Package">
        <Select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
          {creator.packages.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>
              {pkg.title}: {formatNPR(pkg.price_npr)} {RATE_LABEL[pkg.rate_type]}
            </option>
          ))}
          <option value="">Custom request (offer your own price)</option>
        </Select>
      </Field>
      <Field label="Shoot date">
        <Input
          type="date"
          required
          min={tomorrowISO()}
          value={eventDate}
          onChange={(e) => setEventDate(e.target.value)}
        />
      </Field>
      <Field label="District">
        <Select value={district} onChange={(e) => setDistrict(e.target.value)}>
          {choices &&
            Object.entries(choices.districts).map(([province, districts]) => (
              <optgroup key={province} label={province}>
                {districts.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
            ))}
        </Select>
      </Field>
      <Field label="Venue / address">
        <Input
          required
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="e.g. Hotel Barahi, Lakeside"
        />
      </Field>
      <Field label="Details">
        <Textarea
          rows={3}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Event type, hours, number of guests…"
        />
      </Field>
      <Field
        label="Your offer (NPR)"
        hint={
          chosen
            ? `Leave empty to offer the package price, ${formatNPR(chosen.price_npr)}.`
            : "Required for a custom request."
        }
      >
        <Input
          type="number"
          min={1}
          value={offer}
          onChange={(e) => setOffer(e.target.value)}
          required={!chosen}
        />
      </Field>
      <ErrorText message={error} />
      <Button type="submit" className="w-full" disabled={sending}>
        {sending ? "Sending…" : "Send booking request"}
      </Button>
      <p className="text-xs text-muted">
        No payment now. The creator accepts, declines or suggests another price.
      </p>
    </form>
  );
}

/** Message + Book buttons and the report link, shown in the profile sidebar. */
export function CreatorActions({
  creator,
  choices,
}: {
  creator: CreatorDetail;
  choices: Choices | null;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) return null;
  if (!user) {
    return (
      <div className="space-y-2">
        <ButtonLink href={`/login?next=/creators/${creator.id}`} className="w-full">
          Log in to message or book
        </ButtonLink>
        <p className="text-center text-xs text-muted">
          New here?{" "}
          <Link href="/register" className="text-brand-600 hover:underline">
            Create a free account
          </Link>
        </p>
      </div>
    );
  }
  if (user.role !== "client") {
    return (
      <SuccessText message="You're viewing this profile as a creator/admin. Clients see Message and Book buttons here." />
    );
  }

  async function openChat() {
    try {
      const conversation = await api<Conversation>("/api/v1/conversations/", {
        method: "POST",
        body: { creator: creator.id },
      });
      router.push(`/messages?c=${conversation.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open chat.");
    }
  }

  return (
    <div className="space-y-3">
      {!booking ? (
        <>
          <Button className="w-full" onClick={() => setBooking(true)}>
            Request a booking
          </Button>
          <Button variant="secondary" className="w-full" onClick={openChat}>
            Message {creator.display_name.split(" ")[0]}
          </Button>
        </>
      ) : (
        <>
          <BookingForm creator={creator} choices={choices} />
          <Button variant="ghost" className="w-full" onClick={() => setBooking(false)}>
            Cancel
          </Button>
        </>
      )}
      <ErrorText message={error} />
      <div className="border-t border-line pt-2 text-right">
        <ReportForm target={{ creator: creator.id }} />
      </div>
    </div>
  );
}

/** Report link under each review. */
export function ReportReview({ reviewId }: { reviewId: number }) {
  return <ReportForm target={{ review: reviewId }} />;
}
