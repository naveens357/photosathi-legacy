"use client";
/**
 * "My bookings": every booking where the user is the client or the creator,
 * filterable by status.
 */
import Link from "next/link";
import { useEffect, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { StatusBadge } from "@/components/StatusBadge";
import { ButtonLink, Container } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, formatNPR, STATUS_LABEL } from "@/lib/format";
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

  useEffect(() => {
    setBookings(null);
    api<Paginated<Booking>>(`/api/v1/bookings/${status ? `?status=${status}` : ""}`)
      .then((page) => setBookings(page.results))
      .catch(() => setBookings([]));
  }, [status]);

  return (
    <Container className="py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My bookings</h1>
        {user.role === "client" && <ButtonLink href="/creators">Book a creator</ButtonLink>}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab || "all"}
            onClick={() => setStatus(tab)}
            className={`rounded-full px-3 py-1.5 text-sm ${
              status === tab ? "bg-ink text-white" : "border border-line bg-white hover:bg-stone-50"
            }`}
          >
            {tab ? STATUS_LABEL[tab] : "All"}
          </button>
        ))}
      </div>
      {bookings === null && <p className="text-muted">Loading…</p>}
      {bookings?.length === 0 && (
        <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">
          No bookings here yet.
        </p>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
        {bookings?.map((booking) => (
          <li key={booking.id}>
            <Link
              href={`/bookings/${booking.id}`}
              className="flex flex-wrap items-center gap-4 p-4 hover:bg-stone-50"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {booking.my_role === "client" ? booking.creator_name : booking.client_name}
                  <span className="ml-2 text-sm font-normal text-muted">
                    {booking.package_title ?? "Custom request"}
                  </span>
                </p>
                <p className="text-sm text-muted">
                  {formatDate(booking.event_date)} · {booking.event_location},{" "}
                  {booking.event_district}
                </p>
              </div>
              <span className="text-sm font-medium">
                {formatNPR(
                  booking.agreed_price_npr ??
                    booking.counter_price_npr ??
                    booking.offered_price_npr,
                )}
              </span>
              <StatusBadge status={booking.status} />
              {/* Cancel is almost always possible, so it alone isn't "action needed". */}
              {booking.actions.some((a) => a.action !== "cancel") && (
                <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs text-white">
                  Action needed
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}

export default function BookingsPage() {
  return <RequireUser>{(user) => <BookingList user={user} />}</RequireUser>;
}
