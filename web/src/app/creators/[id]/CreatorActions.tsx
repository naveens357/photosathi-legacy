"use client";
/**
 * The interactive side of a profile: Request a booking, Message and
 * Report. What's shown depends on who is signed in.
 */
import { CalendarPlus, Flag, LogIn, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { openChat } from "@/components/ChatDock";
import { Dialog } from "@/components/Dialog";
import {
  Alert,
  Button,
  ButtonLink,
  ErrorText,
  Field,
  Input,
  Select,
  SuccessText,
  Textarea,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatNPR, RATE_LABEL, tomorrowISO } from "@/lib/format";
import type { Booking, Choices, Conversation, CreatorDetail, Paginated } from "@/lib/types";

const REASONS = [
  ["fake", "Fake or stolen work"],
  ["scam", "Scam or payment problem"],
  ["harassment", "Harassment or abuse"],
  ["inappropriate", "Inappropriate content"],
  ["other", "Something else"],
];

/** "Report" link that opens a short form in a dialog (D-020). */
function ReportButton({
  target,
  label,
}: {
  target: { creator: number } | { review: number };
  label: string;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("fake");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="type-body-sm inline-flex min-h-8 items-center gap-1 text-muted hover:text-danger-text hover:underline"
      >
        <Flag className="h-3.5 w-3.5" aria-hidden />
        {done ? "Reported" : label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label}>
        {done ? (
          <SuccessText message="Thanks. A PhotoSathi admin will look at this report. We don't share your name with the person you reported." />
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setError(null);
              try {
                await api("/api/v1/reports/", {
                  method: "POST",
                  body: { ...target, reason, details },
                });
                setDone(true);
              } catch (err) {
                setError(fieldErrors(err).form ?? "We couldn't send the report. Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="What's wrong?">
              <Select value={reason} onChange={(e) => setReason(e.target.value)}>
                {REASONS.map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Details" hint="Optional. What happened, and where?">
              <Textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
            </Field>
            <ErrorText message={error} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={busy}>
                Send report
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}

/** Booking request form for clients (README §3, booking flow). */
function BookingForm({
  creator,
  choices,
  onCancel,
  asStudio,
}: {
  creator: CreatorDetail;
  choices: Choices | null;
  onCancel: () => void;
  /** True when a studio is hiring this creator as a freelancer (D-025). */
  asStudio: boolean;
}) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Booking[]>([]);
  const [jobId, setJobId] = useState("");

  // A studio can attach the freelancer to one of its open client jobs.
  useEffect(() => {
    if (!asStudio) return;
    api<Paginated<Booking>>("/api/v1/bookings/")
      .then((page) =>
        setJobs(
          page.results.filter(
            (b) =>
              b.my_role === "creator" &&
              !b.hired_by_studio &&
              ["requested", "countered", "confirmed"].includes(b.status),
          ),
        ),
      )
      .catch(() => setJobs([]));
  }, [asStudio]);
  const [packageId, setPackageId] = useState(String(creator.packages[0]?.id ?? ""));
  const [eventDate, setEventDate] = useState("");
  const [district, setDistrict] = useState(creator.district || "Kathmandu");
  const [location, setLocation] = useState("");
  const [details, setDetails] = useState("");
  const [offer, setOffer] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  const chosen = creator.packages.find((pkg) => String(pkg.id) === packageId);

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setSending(true);
        setErrors({});
        try {
          const booking = await api<Booking>("/api/v1/bookings/", {
            method: "POST",
            body: {
              creator: creator.id,
              package: packageId ? Number(packageId) : null,
              for_booking: jobId ? Number(jobId) : null,
              event_date: eventDate,
              event_district: district,
              event_location: location,
              details,
              ...(offer ? { offered_price_npr: Number(offer) } : {}),
            },
          });
          router.push(`/bookings/${booking.id}`);
        } catch (err) {
          // Keep everything typed so far; show each error by its field.
          setErrors(fieldErrors(err));
          setSending(false);
        }
      }}
    >
      {asStudio && (
        <Field
          label="For which client job?"
          hint="Optional. Links this freelancer to the job so you can track crew, payments and deliverables together."
          error={errors.for_booking}
        >
          <Select
            value={jobId}
            onChange={(e) => {
              setJobId(e.target.value);
              const job = jobs.find((b) => String(b.id) === e.target.value);
              if (job) {
                setEventDate(job.event_date);
                setDistrict(job.event_district);
                setLocation(job.event_location);
              }
            }}
          >
            <option value="">Not linked to a client job</option>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.client_name}, {formatDate(job.event_date)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Package" error={errors.package}>
        <Select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
          {creator.packages.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>
              {pkg.title}: {formatNPR(pkg.price_npr)} {RATE_LABEL[pkg.rate_type]}
            </option>
          ))}
          <option value="">Custom request</option>
        </Select>
      </Field>
      <Field label="Shoot date" required error={errors.event_date}>
        <Input
          type="date"
          required
          min={tomorrowISO()}
          value={eventDate}
          onChange={(e) => setEventDate(e.target.value)}
        />
      </Field>
      <Field label="District" required error={errors.event_district}>
        <Select value={district} onChange={(e) => setDistrict(e.target.value)}>
          {choices &&
            Object.entries(choices.districts).map(([province, districts]) => (
              <optgroup key={province} label={`${province} Province`}>
                {districts.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
            ))}
        </Select>
      </Field>
      <Field
        label="Venue or address"
        required
        hint="For example: Hotel Barahi, Lakeside"
        error={errors.event_location}
      >
        <Input required value={location} onChange={(e) => setLocation(e.target.value)} />
      </Field>
      <Field
        label="Details"
        hint="Type of event, hours needed, number of guests."
        error={errors.details}
      >
        <Textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
      </Field>
      <Field
        label="Your offer in NPR"
        required={!chosen}
        hint={
          chosen
            ? `Leave empty to offer the package price, ${formatNPR(chosen.price_npr)}.`
            : "Enter the amount you'd like to offer."
        }
        error={errors.offered_price_npr}
      >
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          value={offer}
          onChange={(e) => setOffer(e.target.value)}
          required={!chosen}
        />
      </Field>
      <ErrorText message={errors.form ?? errors.creator} />
      <Button type="submit" size="lg" className="w-full" loading={sending}>
        {asStudio ? "Send freelance request" : "Send booking request"}
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>
        Cancel
      </Button>
      <p className="type-body-sm text-muted">
        Free to send. Nothing is confirmed until the creator accepts.
      </p>
    </form>
  );
}

/** Book + Message actions and the report link, shown in the profile sidebar. */
export function CreatorActions({
  creator,
  choices,
}: {
  creator: CreatorDetail;
  choices: Choices | null;
}) {
  const { user, loading } = useAuth();
  const [booking, setBooking] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ownProfileId, setOwnProfileId] = useState<number | null>(null);
  const firstName = creator.display_name.split(" ")[0];

  // A creator viewing their own profile edits it instead of booking it.
  useEffect(() => {
    if (user?.role !== "creator") return;
    api<{ id: number }>("/api/v1/creators/me/")
      .then((me) => setOwnProfileId(me.id))
      .catch(() => {});
  }, [user]);

  if (loading) return null;
  if (!user) {
    return (
      <div className="space-y-3">
        <ButtonLink
          href={`/login?next=/creators/${creator.id}`}
          size="lg"
          icon={LogIn}
          className="w-full"
        >
          Log in to book or message
        </ButtonLink>
        <p className="type-body-sm text-center text-muted">
          New to PhotoSathi?{" "}
          <Link href="/register" className="font-semibold text-brand-text hover:underline">
            Create a free account
          </Link>
        </p>
      </div>
    );
  }
  if (ownProfileId === creator.id) {
    return (
      <div className="space-y-3">
        <p className="type-body-sm text-muted">This is your public profile, as clients see it.</p>
        <ButtonLink href="/dashboard" size="lg" className="w-full">
          Edit in My studio
        </ButtonLink>
      </div>
    );
  }
  const isStudio = user.role === "creator" && user.creator_kind === "studio";
  if (user.role !== "client" && !isStudio) {
    return (
      <Alert tone="info">
        You&apos;re signed in as a {user.role}. Client and studio accounts can book and message
        creators here.
      </Alert>
    );
  }

  async function startChat() {
    setOpening(true);
    setError(null);
    try {
      const conversation = await api<Conversation>("/api/v1/conversations/", {
        method: "POST",
        body: { creator: creator.id },
      });
      // Open the conversation in the floating chat box (D-036), so the
      // client stays on the profile while they talk.
      openChat(conversation.id);
      setOpening(false);
    } catch (err) {
      setError(fieldErrors(err).form ?? "We couldn't open the chat. Please try again.");
      setOpening(false);
    }
  }

  return (
    <div className="space-y-3">
      {booking ? (
        <BookingForm
          creator={creator}
          choices={choices}
          asStudio={isStudio}
          onCancel={() => setBooking(false)}
        />
      ) : (
        <>
          <Button size="lg" icon={CalendarPlus} className="w-full" onClick={() => setBooking(true)}>
            {isStudio ? "Hire as freelancer" : "Request a booking"}
          </Button>
          <Button
            variant="secondary"
            icon={MessageSquare}
            className="w-full"
            loading={opening}
            onClick={startChat}
          >
            Message {firstName}
          </Button>
        </>
      )}
      <ErrorText message={error} />
      <div className="border-t border-line pt-2 text-right">
        <ReportButton target={{ creator: creator.id }} label="Report this profile" />
      </div>
    </div>
  );
}

/** Report link under each review. */
export function ReportReview({ reviewId }: { reviewId: number }) {
  return <ReportButton target={{ review: reviewId }} label="Report review" />;
}
