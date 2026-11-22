"""
Client list, quotes and invoices, and automatic follow-ups (D-079).

Kept apart from services.py (jobs, money, staff, stock) so the CRM reads
as one piece: who the clients are, what they've spent, what was offered
or billed, and when to get back to them.
"""

from datetime import date, timedelta

from django.db import transaction
from rest_framework.exceptions import ValidationError

from bookings.serializers import person_name
from creators.models import CreatorProfile
from notifications import events
from reviews.models import Review

from .models import Client, Document, FollowUpSettings, Job, Task, Transaction
from .services import job_money

# Shoot types whose anniversary is worth an offer.
ANNIVERSARY_CATEGORIES = {
    "wedding",
    "engagement",
    "pre-wedding",
    "pasni",
    "bratabandha",
}
REVIEW_AFTER_DAYS = 2  # Give the client time to look at the work first.
ANNIVERSARY_NOTICE_DAYS = 14
CHECKIN_AFTER_DAYS = 330  # About 11 months without a job.


# ---------------------------------------------------------------------------
# Clients
# ---------------------------------------------------------------------------


def link_app_clients(owner: CreatorProfile) -> None:
    """
    Give every PhotoSathi job a client in the list: one per person who
    booked, created the first time they appear.
    """
    for job in Job.objects.filter(
        owner=owner, booking__isnull=False, client__isnull=True
    ).select_related("booking__client"):
        user = job.booking.client
        client, _ = Client.objects.get_or_create(
            owner=owner,
            user=user,
            defaults={"name": person_name(user)[:120], "email": user.email},
        )
        job.client = client
        job.save(update_fields=["client"])


def client_for_outside_job(
    owner: CreatorProfile, name: str, phone: str
) -> Client | None:
    """
    The client an outside job names: the one with that phone number, else
    the one with that name, else a new one. None when no name is given.
    """
    name, phone = name.strip(), phone.strip()
    if not name:
        return None
    clients = Client.objects.filter(owner=owner)
    found = (phone and clients.filter(phone=phone).first()) or clients.filter(
        name__iexact=name
    ).first()
    if found:
        if phone and not found.phone:
            found.phone = phone
            found.save(update_fields=["phone"])
        return found
    return Client.objects.create(owner=owner, name=name[:120], phone=phone[:30])


def client_stats(client: Client) -> dict:
    """
    History in numbers: jobs, money (agreed and received), first and last
    shoot. Cancelled jobs don't count.
    """
    jobs = [j for j in client.jobs.all() if j.status != Job.Status.CANCELLED]
    money = [job_money(j) for j in jobs]
    days = sorted(d for j in jobs for d in j.event_dates)
    return {
        "jobs": len(jobs),
        "total_spend": sum(m["price"] or 0 for m in money),
        "received": sum(m["received"] for m in money),
        "first_shoot": days[0] if days else None,
        "last_shoot": days[-1] if days else None,
        "repeat": len(jobs) >= 2,
    }


# ---------------------------------------------------------------------------
# Quotes and invoices
# ---------------------------------------------------------------------------


@transaction.atomic
def next_number(owner: CreatorProfile, kind: str, today: date) -> str:
    """
    The next number for this owner's quotes or invoices this year, e.g.
    "INV-2026-007". The owner's row is locked so two at once can't share
    a number.
    """
    CreatorProfile.objects.select_for_update().get(pk=owner.pk)
    prefix = f"{'Q' if kind == Document.Kind.QUOTE else 'INV'}-{today.year}-"
    numbers = Document.objects.filter(
        owner=owner, number__startswith=prefix
    ).values_list("number", flat=True)
    last = max(
        (int(n.rsplit("-", 1)[1]) for n in numbers if n.rsplit("-", 1)[1].isdigit()),
        default=0,
    )
    return f"{prefix}{last + 1:03d}"


@transaction.atomic
def mark_paid(document: Document, user, today: date) -> Document:
    """
    Mark an invoice paid and record the money in once.

    The money is linked to the job, so the job's "received" goes up. For a
    PhotoSathi job the client's payments are recorded on the booking
    instead (D-026), so nothing is added twice.

    Raises:
        ValidationError: not an invoice, or nothing to pay.
    """
    if document.kind != Document.Kind.INVOICE:
        raise ValidationError({"status": "Only invoices are paid."})
    if document.total < 1:
        raise ValidationError({"items": "This invoice has nothing to pay."})
    if document.payment_id is None and not (document.job and document.job.booking_id):
        document.payment = Transaction.objects.create(
            owner=document.owner,
            kind=Transaction.Kind.INCOME,
            category=Transaction.Category.JOB_PAYMENT,
            amount_npr=document.total,
            date=today,
            job=document.job,
            note=f"Invoice {document.number}"[:200],
            created_by=user,
        )
    document.status = Document.Status.PAID
    document.save(update_fields=["status", "payment"])
    return document


def convert_quote(quote: Document, today: date) -> Document:
    """A new draft invoice with the accepted quote's lines."""
    if quote.kind != Document.Kind.QUOTE:
        raise ValidationError({"kind": "Only quotes can become invoices."})
    if quote.status != Document.Status.ACCEPTED:
        quote.status = Document.Status.ACCEPTED
        quote.save(update_fields=["status"])
    return Document.objects.create(
        owner=quote.owner,
        kind=Document.Kind.INVOICE,
        number=next_number(quote.owner, Document.Kind.INVOICE, today),
        client=quote.client,
        job=quote.job,
        title=quote.title,
        issue_date=today,
        due_date=today + timedelta(days=14),
        items=quote.items,
        discount_npr=quote.discount_npr,
        notes=quote.notes,
    )


# ---------------------------------------------------------------------------
# Automatic follow-ups
# ---------------------------------------------------------------------------


def _task(owner, title: str, due: date, client=None, job=None) -> Task:
    """A follow-up task, and a notification so the owner sees it."""
    task = Task.objects.create(
        owner=owner,
        kind=Task.Kind.FOLLOW_UP,
        title=title[:150],
        due_date=due,
        client=client,
        job=job,
    )
    events.followup_due(owner.user, task)
    return task


def run_followups(today: date) -> dict:
    """
    Every automatic follow-up that is due, once each (D-079).

    - Review requests: a PhotoSathi client with a completed booking and no
      review gets an in-app reminder; for outside clients the owner gets a
      task to ask for one.
    - Anniversaries: before the anniversary of a wedding-type shoot, the
      owner gets a task to send an offer (once a year per job).
    - Check-ins: clients with no job for about 11 months get a task once
      a year.

    Nothing is ever sent to outside clients: PhotoSathi has no way to
    reach them and the owner decides what to say. Returns counts.
    """
    counts = {"review_requests": 0, "anniversaries": 0, "checkins": 0}
    settings = {s.owner_id: s for s in FollowUpSettings.objects.all()}

    def wants(owner_id: int, rule: str) -> bool:
        found = settings.get(owner_id)
        return True if found is None else getattr(found, rule)

    completed = Job.objects.filter(status=Job.Status.COMPLETED).select_related(
        "owner__user", "client", "booking__client", "category"
    )
    for job in completed.filter(review_asked=False):
        if not wants(job.owner_id, "review_requests"):
            continue
        if job.booking_id:
            booking = job.booking
            finished = booking.completed_at and booking.completed_at.date()
            if not finished or finished > today - timedelta(days=REVIEW_AFTER_DAYS):
                continue
            if not Review.objects.filter(booking=booking).exists():
                events.review_request(booking)
                counts["review_requests"] += 1
        else:
            last_day = max(job.event_dates, default=None)
            if last_day is None or last_day > today - timedelta(days=REVIEW_AFTER_DAYS):
                continue
            who = job.client.name if job.client else job.client_name or "the client"
            _task(
                job.owner,
                f"Ask {who} for a review or testimonial",
                today,
                job.client,
                job,
            )
            counts["review_requests"] += 1
        job.review_asked = True
        job.save(update_fields=["review_asked"])

    for job in completed.exclude(anniversary_year=today.year):
        if not job.event_dates or not wants(job.owner_id, "anniversaries"):
            continue
        slug = job.category.slug if job.category else ""
        if slug not in ANNIVERSARY_CATEGORIES:
            continue
        first = min(job.event_dates)
        try:
            anniversary = first.replace(year=today.year)
        except ValueError:  # 29 February.
            anniversary = first.replace(year=today.year, day=28)
        if first.year >= today.year or not (
            today <= anniversary <= today + timedelta(days=ANNIVERSARY_NOTICE_DAYS)
        ):
            continue
        years = today.year - first.year
        who = job.client.name if job.client else job.client_name or "the client"
        _task(
            job.owner,
            f"{years}-year anniversary of {job.title} on {anniversary:%d %b}: "
            f"send {who} an offer",
            anniversary - timedelta(days=7),
            job.client,
            job,
        )
        job.anniversary_year = today.year
        job.save(update_fields=["anniversary_year"])
        counts["anniversaries"] += 1

    quiet_since = today - timedelta(days=CHECKIN_AFTER_DAYS)
    for client in Client.objects.exclude(checkin_year=today.year).select_related(
        "owner__user"
    ):
        if not wants(client.owner_id, "checkins"):
            continue
        days = [
            d
            for j in client.jobs.exclude(status=Job.Status.CANCELLED)
            for d in j.event_dates
        ]
        if not days or max(days) > quiet_since:
            continue
        _task(
            client.owner,
            f"Check in with {client.name}: no shoot in almost a year",
            today,
            client,
        )
        client.checkin_year = today.year
        client.save(update_fields=["checkin_year"])
        counts["checkins"] += 1
    return counts


def followup_settings(owner: CreatorProfile) -> FollowUpSettings:
    """The owner's follow-up choices, created with everything on."""
    found, _ = FollowUpSettings.objects.get_or_create(owner=owner)
    return found
