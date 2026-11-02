"use client";
/**
 * Business insights (D-027): money booked, received and owed, how the
 * business is doing, what's coming up, studio job margins, price checks
 * against the market, and a CSV export of every payment.
 *
 * Every figure comes from the user's own bookings and payment records on
 * PhotoSathi, and each section says what it counts.
 */
import {
  AlertTriangle,
  CalendarClock,
  Download,
  HandCoins,
  ListChecks,
  Scale,
  TrendingUp,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { MonthlyChart } from "@/components/MonthlyChart";
import { RequireUser } from "@/components/RequireUser";
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  EmptyState,
  ErrorText,
  Loading,
  PageHeader,
} from "@/components/ui";
import { api, downloadFile } from "@/lib/api";
import { formatDate, formatNPR, RATE_LABEL, todayISO } from "@/lib/format";
import { formatDays } from "@/lib/nepaliDate";
import type { Insights, User } from "@/lib/types";

/** A headline number with a one-line explanation (playbook: hero number). */
function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-md border border-line bg-surface p-4">
      <p className="type-body-sm text-muted">{label}</p>
      <p className="type-h3 mt-1 tabular-nums">{value}</p>
      {note && <p className="type-body-sm mt-1 text-muted">{note}</p>}
    </div>
  );
}

/** A titled section with an icon and an explanation of what it counts. */
function Section({
  icon: Icon,
  title,
  note,
  children,
}: {
  icon: typeof TrendingUp;
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="type-h3 flex items-center gap-2">
          <Icon className="h-5 w-5 text-muted" aria-hidden />
          {title}
        </h2>
        <p className="type-body-sm text-muted">{note}</p>
      </div>
      {children}
    </Card>
  );
}

function Dashboard({ user }: { user: User }) {
  const [data, setData] = useState<Insights | null>(null);
  const [failed, setFailed] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    api<Insights>("/api/v1/insights/")
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  async function exportCsv() {
    setExportError(null);
    try {
      await downloadFile("/api/v1/insights/?export=csv", `photosathi-payments-${todayISO()}.csv`);
    } catch {
      setExportError("The export didn't download. Please try again.");
    }
  }

  if (failed) {
    return (
      <Container className="py-16">
        <EmptyState
          icon={WifiOff}
          title="We couldn't load your insights"
          text="Check your connection and try again."
          action={<Button onClick={load}>Try again</Button>}
        />
      </Container>
    );
  }
  if (!data) return <Loading label="Adding up your numbers…" />;

  const p = data.provider;
  const h = data.hirer;
  const isStudio = user.creator_kind === "studio";
  const currentMonth = todayISO().slice(0, 7);

  return (
    <Container className="space-y-8 py-8">
      <PageHeader
        title="Insights"
        description="Your bookings and payment records on PhotoSathi, added up. Payments happen outside PhotoSathi, so figures are only as complete as the records you keep."
        actions={
          <Button variant="secondary" icon={Download} onClick={exportCsv}>
            Export payments (CSV)
          </Button>
        }
      />
      <ErrorText message={exportError} />
      {data.awaiting_confirmation > 0 && (
        <Alert
          tone="warning"
          title={`${data.awaiting_confirmation} payment record(s) need your confirmation`}
        >
          Open the booking and press <strong>Confirm received</strong> if the amount is right, so
          both sides&apos; totals match.{" "}
          <Link href="/bookings" className="font-semibold underline">
            Go to bookings
          </Link>
        </Alert>
      )}

      {p && (
        <>
          <section aria-label="Key figures" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Booked"
              value={formatNPR(p.booked_total)}
              note={`${p.bookings_won} confirmed job${p.bookings_won === 1 ? "" : "s"}`}
            />
            <Stat
              label="Received"
              value={formatNPR(p.received_total)}
              note="From recorded payments"
            />
            <Stat
              label="Owed to you"
              value={formatNPR(p.outstanding_total)}
              note={`${p.receivables.length} booking${p.receivables.length === 1 ? "" : "s"} with a balance`}
            />
            <Stat
              label="Average job"
              value={p.average_booking !== null ? formatNPR(p.average_booking) : "-"}
              note={
                p.acceptance_rate !== null
                  ? `You accept ${p.acceptance_rate}% of requests`
                  : "No decided requests yet"
              }
            />
          </section>

          <Section
            icon={TrendingUp}
            title="Booked and received by month"
            note="Booked counts each confirmed job in the month of its shoot (so upcoming months show work already secured). Received counts payments by the date they were paid."
          >
            <MonthlyChart data={p.monthly} currentMonth={currentMonth} />
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section
              icon={HandCoins}
              title="Money owed to you"
              note="Confirmed jobs whose agreed price isn't fully recorded as paid. Delivered work comes first."
            >
              {p.receivables.length === 0 ? (
                <p className="type-body text-muted">
                  Nothing outstanding. Every job is paid in full.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {p.receivables.map((row) => (
                    <li key={row.booking}>
                      <Link
                        href={`/bookings/${row.booking}`}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-sunken"
                      >
                        <span className="type-body min-w-0 flex-1 font-semibold">{row.client}</span>
                        {row.overdue && (
                          <Badge tone="warning" icon={AlertTriangle}>
                            Delivered, not fully paid
                          </Badge>
                        )}
                        <span className="type-body font-semibold tabular-nums">
                          {formatNPR(row.balance)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section
              icon={CalendarClock}
              title="Coming up"
              note="Confirmed shoots in the next 60 days."
            >
              {p.upcoming.length === 0 ? (
                <p className="type-body text-muted">No confirmed shoots in the next 60 days.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {p.upcoming.map((row) => (
                    <li key={row.booking}>
                      <Link
                        href={`/bookings/${row.booking}`}
                        className="block py-3 hover:bg-sunken"
                      >
                        <span className="type-body font-semibold">
                          {formatDays(row.event_dates, row.event_date)}
                        </span>
                        <span className="type-body-sm block text-muted">
                          {row.client} · {row.location}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <Section
            icon={ListChecks}
            title="Deliverables due soon"
            note="Not yet approved and due within 14 days, including overdue ones."
          >
            {p.deliverables_due.length === 0 ? (
              <p className="type-body text-muted">Nothing due in the next two weeks.</p>
            ) : (
              <ul className="divide-y divide-line">
                {p.deliverables_due.map((row) => (
                  <li key={row.id}>
                    <Link
                      href={`/bookings/${row.booking}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-sunken"
                    >
                      <span className="type-body min-w-0 flex-1 font-semibold">{row.title}</span>
                      <span className="type-body-sm text-muted">{row.status}</span>
                      <Badge tone={row.overdue ? "danger" : "neutral"}>
                        {row.overdue ? "Overdue · " : "Due "}
                        {formatDate(row.due_date)}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {isStudio && (
            <Section
              icon={Scale}
              title="Job margins after crew"
              note="For client jobs with hired freelancers: the agreed price minus what you agreed to pay your crew. Other costs (travel, equipment, editing) aren't included."
            >
              {p.jobs.length === 0 ? (
                <p className="type-body text-muted">
                  No jobs with freelance crew yet. Hire a freelancer for a job to see its margin
                  here.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="type-body-sm w-full text-left tabular-nums">
                    <thead className="text-muted">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Job</th>
                        <th className="py-2 pr-4 font-medium">Income</th>
                        <th className="py-2 pr-4 font-medium">Crew cost</th>
                        <th className="py-2 font-medium">Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.jobs.map((job) => (
                        <tr key={job.booking} className="border-t border-line">
                          <td className="py-2 pr-4">
                            <Link
                              href={`/bookings/${job.booking}`}
                              className="font-semibold text-brand-text hover:underline"
                            >
                              {job.client}
                            </Link>
                            <span className="block text-muted">
                              {formatDays(job.event_dates, job.event_date)}
                            </span>
                          </td>
                          <td className="py-2 pr-4">{formatNPR(job.income)}</td>
                          <td className="py-2 pr-4">{formatNPR(job.crew_cost)}</td>
                          <td className="py-2 font-semibold">
                            {formatNPR(job.margin)}
                            {job.margin_percent !== null && (
                              <span className="font-normal text-muted">
                                {" "}
                                ({job.margin_percent}%)
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Section
              icon={TrendingUp}
              title="Top packages"
              note="By booked value across confirmed jobs."
            >
              {p.top_packages.length === 0 ? (
                <p className="type-body text-muted">No confirmed jobs yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {p.top_packages.map((row) => (
                    <li key={row.title} className="flex flex-wrap items-center gap-x-3 py-3">
                      <span className="type-body min-w-0 flex-1 font-semibold">{row.title}</span>
                      <span className="type-body-sm text-muted">
                        {row.bookings} job{row.bookings === 1 ? "" : "s"}
                      </span>
                      <span className="type-body font-semibold tabular-nums">
                        {formatNPR(row.value)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="type-body-sm text-muted">
                {p.repeat_clients} repeat client{p.repeat_clients === 1 ? "" : "s"} ·{" "}
                {p.rating.average !== null
                  ? `rated ${p.rating.average} from ${p.rating.count} review${p.rating.count === 1 ? "" : "s"}`
                  : "no reviews yet"}{" "}
                · {p.pending_requests} request{p.pending_requests === 1 ? "" : "s"} waiting
              </p>
            </Section>

            <Section
              icon={Scale}
              title="Price check"
              note="Each package against the middle (median) price of similar packages on PhotoSathi: same shoot type and same charging basis. Shown when at least 3 others exist."
            >
              {data.benchmarks.length === 0 ? (
                <p className="type-body text-muted">
                  Not enough similar packages on PhotoSathi yet to compare fairly.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.benchmarks.map((row) => {
                    const diff = Math.round(
                      ((row.your_price - row.median_price) / row.median_price) * 100,
                    );
                    return (
                      <li key={row.package} className="py-3">
                        <p className="type-body font-semibold">{row.package}</p>
                        <p className="type-body-sm text-muted tabular-nums">
                          You: {formatNPR(row.your_price)} {RATE_LABEL[row.rate_type]} · median{" "}
                          {formatNPR(row.median_price)} from {row.sample_size} {row.category}{" "}
                          packages ·{" "}
                          <span className="font-semibold text-ink">
                            {diff === 0
                              ? "at the median"
                              : `${Math.abs(diff)}% ${diff > 0 ? "above" : "below"}`}
                          </span>
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}

      <Section
        icon={HandCoins}
        title={p ? "Money you pay out" : "Your spending"}
        note={
          isStudio
            ? "Freelancers you hired and other bookings you made, with what's still owed."
            : "Bookings you made, with what's still owed to creators."
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Agreed" value={formatNPR(h.committed_total)} />
          <Stat label="Paid" value={formatNPR(h.paid_total)} />
          <Stat label="Still to pay" value={formatNPR(h.owed_total)} />
        </div>
        {h.payables.length > 0 && (
          <ul className="divide-y divide-line">
            {h.payables.map((row) => (
              <li key={row.booking}>
                <Link
                  href={`/bookings/${row.booking}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-sunken"
                >
                  <span className="type-body min-w-0 flex-1 font-semibold">{row.creator}</span>
                  {row.is_crew && <Badge tone="info">Crew</Badge>}
                  <span className="type-body-sm text-muted">
                    {formatDays(row.event_dates, row.event_date)}
                  </span>
                  <span className="type-body font-semibold tabular-nums">
                    {formatNPR(row.balance)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {h.committed_total === 0 && !p && (
          <p className="type-body text-muted">
            Once a creator confirms a booking, its price and your payments appear here.
          </p>
        )}
      </Section>
    </Container>
  );
}

export default function InsightsPage() {
  return <RequireUser>{(user) => <Dashboard user={user} />}</RequireUser>;
}
