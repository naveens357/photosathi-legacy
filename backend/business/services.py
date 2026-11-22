"""
Business manager rules and reports (D-078).

Every figure is added up from records the owner can see: jobs, their
team fees and stock used, money in and out, and payments recorded on
PhotoSathi bookings (D-026). Nothing is estimated.
"""

from collections import defaultdict
from datetime import date

from django.db import transaction
from django.db.models import Q, Sum
from rest_framework.exceptions import ValidationError

from bookings.models import Booking, BusyDate, Payment
from bookings.serializers import person_name
from creators.models import CreatorProfile, StudioMember

from .models import (
    Assignment,
    Job,
    MemberPay,
    StockItem,
    StockMovement,
    Task,
    Transaction,
)

BookingStatus = Booking.Status
# App bookings that are real work, and the job status each becomes.
APP_JOB_STATUS = {
    BookingStatus.CONFIRMED: Job.Status.CONFIRMED,
    BookingStatus.DELIVERED: Job.Status.DELIVERED,
    BookingStatus.COMPLETED: Job.Status.COMPLETED,
    BookingStatus.CANCELLED: Job.Status.CANCELLED,
}
# Outside jobs in these statuses block the owner's calendar (D-037).
BLOCKING = {Job.Status.CONFIRMED, Job.Status.EDITING}
# Team members a studio can assign and pay.
WORKING_MEMBERS = (StudioMember.Status.ACTIVE, StudioMember.Status.LISTED)


# ---------------------------------------------------------------------------
# Jobs
# ---------------------------------------------------------------------------


def sync_app_jobs(owner: CreatorProfile) -> None:
    """
    Make sure every confirmed PhotoSathi booking has a Job, and keep the
    jobs' status and days in step with their bookings.

    Called when the owner opens their jobs, so it needs no signal or
    background task. Bookings never confirmed (requests, declines) don't
    become jobs: they are not work yet.
    """
    bookings = (
        Booking.objects.filter(creator=owner)
        .filter(
            Q(status__in=[s for s in APP_JOB_STATUS if s != BookingStatus.CANCELLED])
            | Q(status=BookingStatus.CANCELLED, confirmed_at__isnull=False)
        )
        .select_related("client", "package", "business_job")
    )
    for booking in bookings:
        status = APP_JOB_STATUS[booking.status]
        job = getattr(booking, "business_job", None)
        if job is None:
            if booking.status == BookingStatus.CANCELLED:
                continue
            title = booking.package.title if booking.package else "Custom booking"
            Job.objects.create(
                owner=owner,
                booking=booking,
                title=f"{title} for {person_name(booking.client)}"[:150],
                client_name=person_name(booking.client)[:120],
                event_dates=booking.event_dates,
                district=booking.event_district,
                location=booking.event_location,
                status=status,
            )
        elif job.status != status or job.event_dates != booking.event_dates:
            # "Editing" is the owner's own step between shot and delivered.
            if not (
                job.status == Job.Status.EDITING and status == Job.Status.CONFIRMED
            ):
                job.status = status
            job.event_dates = booking.event_dates
            job.save(update_fields=["status", "event_dates", "updated_at"])


@transaction.atomic
def block_calendar(job: Job, today: date) -> None:
    """
    Keep the owner's busy days in step with an outside job (D-037).

    A confirmed outside job marks its future days busy, so clients can't
    book the owner then and search hides them; cancelling, moving or
    deleting the job frees those days again. Days the owner marked busy
    themselves are never touched.
    """
    if job.booking_id:
        return  # App bookings already block the calendar.
    wanted = (
        {d for d in job.event_dates if d >= today} if job.status in BLOCKING else set()
    )
    BusyDate.objects.filter(job=job).exclude(date__in=wanted).delete()
    for day in wanted:
        BusyDate.objects.get_or_create(
            creator=job.owner,
            date=day,
            defaults={"job": job, "note": f"Job: {job.title}"[:120]},
        )


def job_money(job: Job) -> dict:
    """
    What a job earns and costs.

    Returns:
        price: the agreed price (the booking's for app jobs);
        received: payments recorded on the booking plus money in linked
            to the job;
        crew: team fees agreed on the job, plus freelancers hired for it
            through PhotoSathi (D-025);
        stock: cost of stock used on it;
        other: other money out linked to it (travel, rentals...);
        profit: price minus every cost (None until there's a price).

    Freelancer and salary payments are not counted again under "other":
    they pay fees already counted in "crew".
    """
    price = job.price_npr
    received = 0
    crew = sum(a.fee_npr for a in job.assignments.all())
    if job.booking_id:
        booking = job.booking
        price = booking.agreed_price_npr
        received += sum(p.amount_npr for p in booking.payments.all())
        crew += sum(
            c.agreed_price_npr or 0
            for c in booking.crew_bookings.all()
            if c.status in APP_JOB_STATUS and c.status != BookingStatus.CANCELLED
        )
    received += sum(
        t.amount_npr
        for t in job.transactions.all()
        if t.kind == Transaction.Kind.INCOME
    )
    other = sum(
        t.amount_npr
        for t in job.transactions.all()
        if t.kind == Transaction.Kind.EXPENSE
        and t.category
        not in (Transaction.Category.FREELANCER, Transaction.Category.SALARY)
    )
    stock = sum(
        -m.change * m.unit_cost_npr for m in job.stock_used.all() if m.change < 0
    )
    costs = crew + stock + other
    return {
        "price": price,
        "received": received,
        "balance": None if price is None else price - received,
        "crew": crew,
        "stock": stock,
        "other": other,
        "costs": costs,
        "profit": None if price is None else price - costs,
    }


# ---------------------------------------------------------------------------
# Money
# ---------------------------------------------------------------------------


def _month(day: date) -> str:
    """ "2026-11" for a date."""
    return f"{day.year:04d}-{day.month:02d}"


def month_keys(today: date, count: int = 12) -> list[str]:
    """The last `count` months, oldest first, ending with this one."""
    total = today.year * 12 + today.month - 1
    keys = []
    for offset in range(-count + 1, 1):
        year, month = divmod(total + offset, 12)
        keys.append(f"{year:04d}-{month + 1:02d}")
    return keys


def money_lines(owner: CreatorProfile) -> list[dict]:
    """
    Every money record in the owner's books, newest first: their own
    entries plus payments recorded on PhotoSathi bookings, so app money is
    never typed in twice.

    Each line: {date, kind, category, amount, label, source}.
    """
    lines = [
        {
            "id": t.pk,
            "date": t.date,
            "kind": t.kind,
            "category": t.category,
            "amount": t.amount_npr,
            "label": t.note or t.get_category_display(),
            "source": "manual",
        }
        for t in Transaction.objects.filter(owner=owner)
    ]
    # Clients paying the owner on PhotoSathi bookings.
    for payment in Payment.objects.filter(booking__creator=owner).select_related(
        "booking__client"
    ):
        lines.append(
            {
                "id": None,
                "date": payment.paid_on,
                "kind": Transaction.Kind.INCOME,
                "category": Transaction.Category.JOB_PAYMENT,
                "amount": payment.amount_npr,
                "label": f"Booking payment from {person_name(payment.booking.client)}",
                "source": "app",
            }
        )
    # A studio paying freelancers it hired on PhotoSathi (D-025).
    for payment in Payment.objects.filter(
        booking__client=owner.user, booking__for_booking__isnull=False
    ).select_related("booking__creator"):
        lines.append(
            {
                "id": None,
                "date": payment.paid_on,
                "kind": Transaction.Kind.EXPENSE,
                "category": Transaction.Category.FREELANCER,
                "amount": payment.amount_npr,
                "label": f"Crew payment to {payment.booking.creator.display_name}",
                "source": "app",
            }
        )
    lines.sort(key=lambda line: line["date"], reverse=True)
    return lines


def summary(owner: CreatorProfile, today: date) -> dict:
    """
    The overview: this month and year, a 12-month chart, money out by
    category, upcoming jobs, tasks due, low stock and what staff are owed.
    """
    sync_app_jobs(owner)
    keys = month_keys(today)
    by_month = {key: {"month": key, "income": 0, "expense": 0} for key in keys}
    year_income = year_expense = 0
    categories: dict[str, int] = defaultdict(int)
    for line in money_lines(owner):
        key = _month(line["date"])
        field = "income" if line["kind"] == Transaction.Kind.INCOME else "expense"
        if key in by_month:
            by_month[key][field] += line["amount"]
        if line["date"].year == today.year:
            if field == "income":
                year_income += line["amount"]
            else:
                year_expense += line["amount"]
                categories[line["category"]] += line["amount"]
    months = [{**m, "profit": m["income"] - m["expense"]} for m in by_month.values()]
    this_month = months[-1]

    jobs = Job.objects.filter(owner=owner).exclude(
        status__in=[Job.Status.CANCELLED, Job.Status.COMPLETED]
    )
    upcoming = sorted(
        (
            {
                "id": j.pk,
                "title": j.title,
                "date": min(d for d in j.event_dates if d >= today),
            }
            for j in jobs
            if any(d >= today for d in j.event_dates)
        ),
        key=lambda item: item["date"],
    )[:5]
    open_tasks = Task.objects.filter(owner=owner).exclude(status=Task.Status.DONE)
    labels = dict(Transaction.Category.choices)
    return {
        "this_month": this_month,
        "year": {
            "year": today.year,
            "income": year_income,
            "expense": year_expense,
            "profit": year_income - year_expense,
        },
        "months": months,
        "expense_by_category": sorted(
            (
                {"category": key, "label": labels.get(key, key), "amount": value}
                for key, value in categories.items()
            ),
            key=lambda item: -item["amount"],
        ),
        "active_jobs": jobs.count(),
        "upcoming_jobs": upcoming,
        "tasks_open": open_tasks.count(),
        "tasks_overdue": open_tasks.filter(due_date__lt=today).count(),
        "low_stock": [
            {"id": i.pk, "name": i.name, "quantity": i.quantity, "unit": i.unit}
            for i in StockItem.objects.filter(owner=owner)
            if i.is_low
        ],
        "staff_owed": sum(row["owed"] for row in staff_report(owner, today)["members"]),
    }


# ---------------------------------------------------------------------------
# Staff
# ---------------------------------------------------------------------------


def staff_report(owner: CreatorProfile, today: date, year: int | None = None) -> dict:
    """
    What each team member earned and was paid (D-078).

    For each member: pay type, jobs worked this year, fees agreed on jobs
    (all time), freelancer fees and salary paid this year, and what is
    still owed (fees agreed minus freelancer fees paid, all time).
    Totals split permanent staff from freelancers.
    """
    year = year or today.year
    members = StudioMember.objects.filter(
        studio=owner, status__in=WORKING_MEMBERS
    ).select_related("creator__user", "pay")
    rows = []
    totals = {"salary_paid": 0, "freelancer_paid": 0, "owed": 0}
    for member in members:
        pay = getattr(member, "pay", None)
        assignments = Assignment.objects.filter(member=member).select_related("job")
        fees_all = sum(a.fee_npr for a in assignments)
        jobs_this_year = {
            a.job_id
            for a in assignments
            if any(d.year == year for d in a.job.event_dates)
        }
        paid = Transaction.objects.filter(owner=owner, member=member)
        salary = paid.filter(category=Transaction.Category.SALARY, date__year=year)
        freelance_year = paid.filter(
            category=Transaction.Category.FREELANCER, date__year=year
        )
        freelance_all = paid.filter(category=Transaction.Category.FREELANCER)
        salary_paid = salary.aggregate(s=Sum("amount_npr"))["s"] or 0
        fees_paid = freelance_year.aggregate(s=Sum("amount_npr"))["s"] or 0
        owed = max(
            0, fees_all - (freelance_all.aggregate(s=Sum("amount_npr"))["s"] or 0)
        )
        totals["salary_paid"] += salary_paid
        totals["freelancer_paid"] += fees_paid
        totals["owed"] += owed
        rows.append(
            {
                "member_id": member.pk,
                "name": (
                    member.creator.display_name if member.creator_id else member.name
                ),
                "role": member.role,
                "on_photosathi": member.creator_id is not None,
                "pay_type": pay.pay_type if pay else MemberPay.PayType.PER_JOB,
                "monthly_salary_npr": pay.monthly_salary_npr if pay else None,
                "default_fee_npr": pay.default_fee_npr if pay else None,
                "phone": pay.phone if pay else "",
                "jobs": len(jobs_this_year),
                "fees_agreed": fees_all,
                "salary_paid": salary_paid,
                "fees_paid": fees_paid,
                "paid_total": salary_paid + fees_paid,
                "owed": owed,
            }
        )
    return {"year": year, "members": rows, "totals": totals}


@transaction.atomic
def run_payroll(owner: CreatorProfile, month: str, pay_day: date, user) -> int:
    """
    Record this month's salary for every salaried member who hasn't been
    paid for it yet.

    Returns:
        How many salaries were recorded (0 if all were already paid).
    """
    created = 0
    for pay in MemberPay.objects.filter(
        member__studio=owner,
        member__status__in=WORKING_MEMBERS,
        pay_type=MemberPay.PayType.SALARY,
        monthly_salary_npr__gt=0,
    ).select_related("member"):
        _, made = Transaction.objects.get_or_create(
            owner=owner,
            member=pay.member,
            category=Transaction.Category.SALARY,
            pay_month=month,
            defaults={
                "kind": Transaction.Kind.EXPENSE,
                "amount_npr": pay.monthly_salary_npr,
                "date": pay_day,
                "note": f"Salary for {month}",
                "created_by": user,
            },
        )
        created += made
    return created


# ---------------------------------------------------------------------------
# Stock
# ---------------------------------------------------------------------------


@transaction.atomic
def move_stock(item: StockItem, data: dict, user, today: date) -> StockMovement:
    """
    Change a stock level and record why.

    A purchase with a cost also records the money spent (category
    "stock") and updates the item's cost per unit; using stock on a job
    charges its cost to that job.

    Raises:
        ValidationError: no change, or more taken out than is in stock.
    """
    item = StockItem.objects.select_for_update().get(pk=item.pk)
    reason = data["reason"]
    quantity = data["quantity"]
    change = quantity if reason == StockMovement.Reason.PURCHASE else -quantity
    if reason == StockMovement.Reason.ADJUST:
        change = data.get("change", 0)
    if change == 0:
        raise ValidationError({"quantity": "Enter how many."})
    if item.quantity + change < 0:
        raise ValidationError(
            {"quantity": f"Only {item.quantity} {item.unit} in stock."}
        )
    unit_cost = data.get("unit_cost_npr") or item.unit_cost_npr
    movement = StockMovement.objects.create(
        item=item,
        change=change,
        reason=reason,
        job=data.get("job"),
        unit_cost_npr=unit_cost,
        note=data.get("note", ""),
        date=data.get("date") or today,
    )
    item.quantity += change
    if reason == StockMovement.Reason.PURCHASE and data.get("unit_cost_npr"):
        item.unit_cost_npr = data["unit_cost_npr"]
        Transaction.objects.create(
            owner=item.owner,
            kind=Transaction.Kind.EXPENSE,
            category=Transaction.Category.STOCK,
            amount_npr=data["unit_cost_npr"] * quantity,
            date=movement.date,
            note=f"Bought {quantity} {item.unit} {item.name}"[:200],
            created_by=user,
        )
    item.save(update_fields=["quantity", "unit_cost_npr"])
    return movement
