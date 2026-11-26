"""
Business insights for creators, studios and clients (D-027).

Everything here is read-only and computed from the user's own bookings,
payment records, deliverables and reviews, so the numbers are always
explainable: each figure says exactly which records it adds up.

Money is booked-value and recorded-payment based. PhotoSathi moves no
money (D-010), so "received" means payments recorded on bookings.
"""

import csv
import io
from collections import defaultdict
from datetime import date, timedelta
from statistics import median

from django.db.models import Avg, Count, Q
from django.utils import timezone

from creators.models import CreatorProfile, Package
from reviews.models import Review

from .models import Booking, Deliverable, Payment
from .progress import MONEY_STATUSES, payment_totals

Status = Booking.Status
DECIDED = (
    Status.CONFIRMED,
    Status.DELIVERED,
    Status.COMPLETED,
    Status.DECLINED,
)
WON = (Status.CONFIRMED, Status.DELIVERED, Status.COMPLETED)


def _month_keys(today: date, past: int = 8, ahead: int = 3) -> list[str]:
    """
    Month labels "YYYY-MM" from `past` months ago to `ahead` months on.

    Upcoming months are included because confirmed future shoots are
    already booked income.
    """
    keys = []
    total = today.year * 12 + today.month - 1
    for offset in range(-past, ahead + 1):
        year, month = divmod(total + offset, 12)
        keys.append(f"{year:04d}-{month + 1:02d}")
    return keys


def _provider_insights(user, today: date) -> dict:
    """Figures for the work a creator or studio sells."""
    bookings = list(
        Booking.objects.filter(creator__user=user)
        .select_related("client__creator_profile", "package")
        .prefetch_related("payments", "crew_bookings__payments")
    )
    won = [b for b in bookings if b.status in WON]
    decided = [b for b in bookings if b.status in DECIDED]

    # Monthly booked value (by shoot month) and money received (by paid date).
    months = _month_keys(today)
    booked = defaultdict(int)
    received = defaultdict(int)
    for booking in won:
        booked[booking.event_date.strftime("%Y-%m")] += booking.agreed_price_npr or 0
        for payment in booking.payments.all():
            received[payment.paid_on.strftime("%Y-%m")] += payment.amount_npr

    # Money still owed, flagging work already delivered but not fully paid.
    receivables = []
    for booking in won:
        totals = payment_totals(booking)
        if totals["balance"]:
            receivables.append(
                {
                    "booking": booking.pk,
                    "client": booking.client.display_name,
                    "event_date": booking.event_date,
                    "event_dates": booking.event_dates,
                    "balance": totals["balance"],
                    "overdue": booking.status in (Status.DELIVERED, Status.COMPLETED),
                }
            )
    receivables.sort(key=lambda row: (not row["overdue"], row["event_date"]))

    # Studios: what each client job earns after paying its freelance crew.
    jobs = []
    for booking in won:
        crew = [c for c in booking.crew_bookings.all() if c.status in WON]
        if not crew:
            continue
        crew_cost = sum(c.agreed_price_npr or 0 for c in crew)
        income = booking.agreed_price_npr or 0
        jobs.append(
            {
                "booking": booking.pk,
                "client": booking.client.display_name,
                "event_date": booking.event_date,
                "event_dates": booking.event_dates,
                "income": income,
                "crew_cost": crew_cost,
                "margin": income - crew_cost,
                "margin_percent": (
                    round((income - crew_cost) / income * 100) if income else None
                ),
            }
        )

    # Which packages bring in the most booked value.
    by_package = defaultdict(lambda: {"bookings": 0, "value": 0})
    for booking in won:
        title = booking.package.title if booking.package else "Custom requests"
        by_package[title]["bookings"] += 1
        by_package[title]["value"] += booking.agreed_price_npr or 0
    top_packages = sorted(
        ({"title": title, **values} for title, values in by_package.items()),
        key=lambda row: row["value"],
        reverse=True,
    )[:5]

    clients = [b.client_id for b in won]
    repeat_clients = sum(1 for client in set(clients) if clients.count(client) > 1)
    rating = Review.objects.filter(creator__user=user).aggregate(
        average=Avg("rating"), count=Count("pk")
    )

    upcoming = [
        {
            "booking": b.pk,
            "client": b.client.display_name,
            "event_date": b.event_date,
            "event_dates": b.event_dates,
            "location": f"{b.event_location}, {b.event_district}",
        }
        for b in sorted(won, key=lambda b: b.event_date)
        # D-068: a multi-day job stays upcoming until its last day.
        if b.status == Status.CONFIRMED
        and b.last_date >= today
        and b.event_date <= today + timedelta(days=60)
    ]
    due_soon = [
        {
            "id": d.pk,
            "booking": d.booking_id,
            "title": d.title,
            "due_date": d.due_date,
            "status": d.get_status_display(),
            "overdue": d.due_date < today,
        }
        for d in Deliverable.objects.filter(
            booking__creator__user=user,
            due_date__isnull=False,
            due_date__lte=today + timedelta(days=14),
        )
        .exclude(status=Deliverable.Status.APPROVED)
        .order_by("due_date")
    ]

    total_booked = sum(b.agreed_price_npr or 0 for b in won)
    return {
        "booked_total": total_booked,
        "received_total": sum(received.values()),
        "outstanding_total": sum(row["balance"] for row in receivables),
        "average_booking": round(total_booked / len(won)) if won else None,
        "bookings_won": len(won),
        "requests_total": len(bookings),
        "acceptance_rate": round(len(won) / len(decided) * 100) if decided else None,
        "pending_requests": sum(
            b.status in (Status.REQUESTED, Status.COUNTERED) for b in bookings
        ),
        "repeat_clients": repeat_clients,
        "rating": {
            "average": round(rating["average"], 1) if rating["average"] else None,
            "count": rating["count"],
        },
        "monthly": [
            {"month": key, "booked": booked[key], "received": received[key]}
            for key in months
        ],
        "receivables": receivables,
        "jobs": jobs,
        "top_packages": top_packages,
        "upcoming": upcoming,
        "deliverables_due": due_soon,
    }


def _hirer_insights(user) -> dict:
    """Figures for money the user pays out: clients, or studios paying crew."""
    bookings = list(
        Booking.objects.filter(client=user, status__in=MONEY_STATUSES)
        .select_related("creator__user")
        .prefetch_related("payments")
    )
    payables = []
    for booking in bookings:
        totals = payment_totals(booking)
        if totals["balance"]:
            payables.append(
                {
                    "booking": booking.pk,
                    "creator": booking.creator.display_name,
                    "event_date": booking.event_date,
                    "event_dates": booking.event_dates,
                    "balance": totals["balance"],
                    "is_crew": booking.for_booking_id is not None,
                }
            )
    return {
        "committed_total": sum(b.agreed_price_npr or 0 for b in bookings),
        "paid_total": sum(payment_totals(b)["paid"] for b in bookings),
        "owed_total": sum(row["balance"] for row in payables),
        "payables": sorted(payables, key=lambda row: row["event_date"]),
    }


def _price_benchmarks(user) -> list[dict]:
    """
    Compare the creator's packages with others on PhotoSathi.

    For each of the creator's active packages: the median price of other
    active packages in the same category and charging basis. Shown only
    when at least 3 others exist, so the figure means something.
    """
    rows = []
    mine = Package.objects.filter(creator__user=user, is_active=True).select_related(
        "category"
    )
    for package in mine:
        if package.category is None:
            continue
        others = list(
            Package.objects.filter(
                is_active=True,
                category=package.category,
                rate_type=package.rate_type,
                creator__user__is_active=True,
            )
            .exclude(creator__user=user)
            .values_list("price_npr", flat=True)
        )
        if len(others) < 3:
            continue
        rows.append(
            {
                "package": package.title,
                "category": package.category.name,
                "rate_type": package.rate_type,
                "your_price": package.price_npr,
                "median_price": round(median(others)),
                "sample_size": len(others),
            }
        )
    return rows


def build_insights(user) -> dict:
    """
    All insight figures for one user.

    Returns:
        {"provider": ... or None, "hirer": ..., "benchmarks": [...],
         "awaiting_confirmation": int}. `provider` is None for clients.
    """
    today = timezone.localdate()
    is_provider = CreatorProfile.objects.filter(user=user).exists()
    awaiting = (
        Payment.objects.filter(
            Q(booking__client=user) | Q(booking__creator__user=user),
            confirmed_at__isnull=True,
        )
        .exclude(recorded_by=user)
        .count()
    )
    return {
        "provider": _provider_insights(user, today) if is_provider else None,
        "hirer": _hirer_insights(user),
        "benchmarks": _price_benchmarks(user) if is_provider else [],
        "awaiting_confirmation": awaiting,
    }


def ledger_csv(user) -> str:
    """
    Every payment record on the user's bookings as CSV, for accounts or a
    spreadsheet. "Direction" is "in" for money received, "out" for paid.
    """
    payments = (
        Payment.objects.filter(Q(booking__client=user) | Q(booking__creator__user=user))
        .select_related("booking__client__creator_profile", "booking__creator__user")
        .order_by("paid_on", "pk")
    )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Date",
            "Direction",
            "Amount (NPR)",
            "Method",
            "Booking",
            "With",
            "Confirmed",
            "Note",
        ]
    )
    for payment in payments:
        booking = payment.booking
        incoming = booking.creator.user_id == user.pk
        writer.writerow(
            [
                payment.paid_on.isoformat(),
                "in" if incoming else "out",
                payment.amount_npr,
                payment.get_method_display(),
                booking.pk,
                safe_cell(
                    booking.client.display_name
                    if incoming
                    else booking.creator.display_name
                ),
                "yes" if payment.confirmed_at else "no",
                safe_cell(payment.note),
            ]
        )
    return buffer.getvalue()


# Characters that make a spreadsheet treat a cell as a formula.
FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(value: str) -> str:
    """
    SECURITY (D-082): text typed by someone else (a name, a payment note)
    is exported as text, never as a formula. "=HYPERLINK(...)" written in
    a payment note would otherwise run when the other side opens their
    ledger in Excel or Google Sheets (CSV injection); a leading apostrophe
    makes spreadsheets show it as plain text.
    """
    value = str(value or "")
    return f"'{value}" if value.startswith(FORMULA_START) else value
