"use client";
/**
 * "Bookings": every booking where the user is the client or the creator,
 * filterable by status. Bookings that need the user's response are
 * marked so they stand out.
 */
import { CalendarX2, ChevronRight, MessageSquareQuote, Search, WifiOff } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Badge,
  Button,
  ButtonLink,
  Container,
  EmptyState,
  Loading,
  PageHeader,
} from "@/components/ui";
import { api } from "@/lib/api";
import { formatNPR, STATUS_LABEL } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import type { Booking, BookingStatus, Paginated, User } from "@/lib/types";

const TABS: ("" | BookingStatus)[] = [
  "",
  "requested",
  "countered",
  "confirmed",
  "delivered",
  "completed",
];

function BookingList({ user }: { user: User }) {
  const [status, setStatus] = useState<"" | BookingStatus>("");
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setBookings(null);
    setFailed(false);
    api<Paginated<Booking>>(`/api/v1/bookings/${status ? `?status=${status}` : ""}`)
      .then((page) => setBookings(page.results))
      .catch(() => setFailed(true));
  }, [status]);
  useEffect(load, [load]);

  return (
    <Container className="py-8">
      <PageHeader
        title="Bookings"
        description={
          user.role === "creator"
            ? "Requests from clients and the shoots you've agreed to."
            : "Your requests to creators and their progress."
        }
        actions={
          (user.role === "client" || user.creator_kind === "studio") && (
            <div className="flex flex-wrap gap-2">
              {/* D-063: briefs sent to several creators at once. */}
              <ButtonLink href="/quotes" variant="secondary" icon={MessageSquareQuote}>
                Price requests
              </ButtonLink>
              {user.role === "client" && (
                <ButtonLink href="/creators" icon={Search}>
                  Find a creator
                </ButtonLink>
              )}
            </div>
          )
        }
      />
      <div
        className="mb-5 flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filter by status"
      >
        {TABS.map((tab) => (
          <button
            key={tab || "all"}
            role="tab"
            aria-selected={status === tab}
            onClick={() => setStatus(tab)}
            className={`type-body-sm h-10 shrink-0 rounded-full border px-4 font-medium ${
              status === tab
                ? "border-brand bg-brand-soft text-brand-text"
                : "border-line bg-surface hover:border-line-strong"
            }`}
          >
            {tab ? STATUS_LABEL[tab] : "All"}
          </button>
        ))}
      </div>

      {failed && (
        <EmptyState
          icon={WifiOff}
          title="We couldn't load your bookings"
          text="Check your connection and try again."
          action={<Button onClick={load}>Try again</Button>}
        />
      )}
      {!failed && bookings === null && <Loading />}
      {bookings?.length === 0 && (
        <EmptyState
          icon={CalendarX2}
          title={status ? `No ${STATUS_LABEL[status].toLowerCase()} bookings` : "No bookings yet"}
          text={
            user.role === "client"
              ? "When you send a booking request to a creator, it appears here."
              : "When a client sends you a booking request, it appears here."
          }
          action={
            user.role === "client" ? (
              <ButtonLink href="/creators">Find a creator</ButtonLink>
            ) : (
              <ButtonLink href="/dashboard" variant="secondary">
                Improve your profile
              </ButtonLink>
            )
          }
        />
      )}
      {bookings && bookings.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
          {bookings.map((booking) => {
            const needsYou = booking.actions.some((a) => a.action !== "cancel");
            return (
              <li key={booking.id}>
                <Link
                  href={`/bookings/${booking.id}`}
                  className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 hover:bg-sunken sm:p-5"
                >
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="type-body font-semibold">
                      {booking.my_role === "client" ? booking.creator_name : booking.client_name}
                    </p>
                    <p className="type-body-sm text-muted">
                      {booking.package_title ?? "Custom request"} ·{" "}
                      {formatDays(booking.event_dates, booking.event_date)} ·{" "}
                      {booking.event_district}
                    </p>
                  </div>
                  <span className="type-body font-semibold tabular-nums">
                    {formatNPR(
                      booking.agreed_price_npr ??
                        booking.counter_price_npr ??
                        booking.offered_price_npr,
                    )}
                  </span>
                  <span className="flex items-center gap-2">
                    {/* Cancel is almost always possible, so it alone isn't "your turn". */}
                    {needsYou && <Badge tone="brand">Your turn</Badge>}
                    <StatusBadge status={booking.status} />
                    <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Container>
  );
}

export default function BookingsPage() {
  return <RequireUser>{(user) => <BookingList user={user} />}</RequireUser>;
}
