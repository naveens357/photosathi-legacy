"use client";
/**
 * Business overview (D-078): this month and year, a 12-month chart of
 * money in and out, where the money went, and what needs attention
 * (upcoming jobs, overdue tasks, low stock, staff owed).
 */
import { AlertTriangle, CalendarClock, Package, Users } from "lucide-react";
import Link from "next/link";

import { Card, ErrorText, Loading } from "@/components/ui";
import { type BusinessSummary, monthLabel } from "@/lib/business";
import { formatDateBoth } from "@/lib/nepaliDate";
import { useApiData } from "@/lib/useApiData";

import { money, Stat } from "./bits";

function Chart({ months }: { months: BusinessSummary["months"] }) {
  const top = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  return (
    <figure>
      <figcaption className="type-body-sm mb-3 flex flex-wrap gap-4 text-muted">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] bg-brand" aria-hidden /> Money in
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] bg-warning-text" aria-hidden /> Money out
        </span>
      </figcaption>
      <ul className="space-y-2">
        {months.map((m) => (
          <li key={m.month} className="grid grid-cols-[72px_1fr_auto] items-center gap-3">
            <span className="type-body-sm text-muted">{monthLabel(m.month)}</span>
            <span className="space-y-1" aria-hidden>
              <span
                className="block h-2 rounded-full bg-brand"
                style={{ width: `${(m.income / top) * 100}%` }}
              />
              <span
                className="block h-2 rounded-full bg-warning-text"
                style={{ width: `${(m.expense / top) * 100}%` }}
              />
            </span>
            <span className="type-body-sm tabular-nums">
              <span className="sr-only">
                {monthLabel(m.month)}: in {money(m.income)}, out {money(m.expense)}, profit{" "}
              </span>
              {money(m.profit)}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function Overview({ studio }: { studio: boolean }) {
  const { data, error } = useApiData<BusinessSummary>("/api/v1/business/summary/");
  if (error) return <ErrorText message={error} />;
  if (!data) return <Loading />;

  const month = data.this_month;
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Money in this month" value={money(month.income)} />
        <Stat label="Money out this month" value={money(month.expense)} />
        <Stat
          label="Profit this month"
          value={money(month.profit)}
          tone={month.profit >= 0 ? "good" : "bad"}
        />
        <Stat
          label={`Profit in ${data.year.year}`}
          value={money(data.year.profit)}
          note={`${money(data.year.income)} in · ${money(data.year.expense)} out`}
          tone={data.year.profit >= 0 ? "good" : "bad"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <h2 className="type-h3 mb-1">Last 12 months</h2>
          <p className="type-body-sm mb-4 text-muted">
            Includes payments recorded on PhotoSathi bookings and everything you entered. The number
            on the right is the month&apos;s profit.
          </p>
          <Chart months={data.months} />
        </Card>
        <div className="space-y-6">
          <Card>
            <h2 className="type-h3 flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-brand-text" aria-hidden /> Coming up
            </h2>
            {data.upcoming_jobs.length === 0 ? (
              <p className="type-body-sm mt-2 text-muted">No upcoming shoots.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.upcoming_jobs.map((job) => (
                  <li key={job.id}>
                    <Link href={`/business/jobs/${job.id}`} className="hover:underline">
                      <span className="type-body font-semibold">{job.title}</span>
                      <span className="type-body-sm block text-muted">
                        {formatDateBoth(job.date)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="space-y-2">
            <h2 className="type-h3">Needs attention</h2>
            <p className="type-body-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-warning-text" aria-hidden />
              {data.tasks_overdue} overdue of {data.tasks_open} open tasks
            </p>
            <p className="type-body-sm flex items-center gap-2">
              <Package className="h-4 w-4 text-warning-text" aria-hidden />
              {data.low_stock.length === 0
                ? "Stock levels are fine"
                : `Low stock: ${data.low_stock.map((s) => `${s.name} (${s.quantity})`).join(", ")}`}
            </p>
            {studio && (
              <p className="type-body-sm flex items-center gap-2">
                <Users className="h-4 w-4 text-warning-text" aria-hidden />
                {data.staff_owed > 0
                  ? `${money(data.staff_owed)} owed to freelancers`
                  : "No fees owed"}
              </p>
            )}
          </Card>
        </div>
      </div>

      {data.expense_by_category.length > 0 && (
        <Card>
          <h2 className="type-h3 mb-3">Where the money went in {data.year.year}</h2>
          <ul className="space-y-2">
            {data.expense_by_category.map((line) => (
              <li key={line.category} className="flex justify-between gap-4">
                <span>{line.label}</span>
                <span className="tabular-nums">{money(line.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
