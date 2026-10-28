/**
 * A studio's crew for one client job (D-025): the freelancers it hired,
 * their booking status and what the studio has paid them. Only the
 * studio sees this; the API returns an empty list to anyone else.
 */
import { UserPlus, Users } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/StatusBadge";
import { ButtonLink, Card } from "@/components/ui";
import { formatNPR } from "@/lib/format";
import type { Booking } from "@/lib/types";

export function CrewPanel({ booking }: { booking: Booking }) {
  const open = ["requested", "countered", "confirmed"].includes(booking.status);
  if (booking.crew.length === 0 && !open) return null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="type-h3 flex items-center gap-2">
            <Users className="h-5 w-5 text-muted" aria-hidden />
            Crew for this job
          </h2>
          <p className="type-body-sm text-muted">
            Freelancers you hired for this booking. Your client doesn&apos;t see this section.
          </p>
        </div>
        {open && (
          <ButtonLink
            href="/creators?kind=individual"
            variant="secondary"
            size="sm"
            icon={UserPlus}
          >
            Hire a freelancer
          </ButtonLink>
        )}
      </div>
      {booking.crew.length === 0 ? (
        <p className="type-body text-muted">
          No freelancers yet. Open a creator&apos;s profile, press Hire as freelancer, and choose
          this job.
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {booking.crew.map((crew) => (
            <li key={crew.id}>
              <Link
                href={`/bookings/${crew.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:bg-sunken"
              >
                <span className="type-body min-w-0 flex-1 font-semibold">{crew.creator_name}</span>
                <span className="type-body-sm tabular-nums text-muted">
                  Paid {formatNPR(crew.money.paid)} of {formatNPR(crew.money.agreed)}
                </span>
                <StatusBadge status={crew.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
