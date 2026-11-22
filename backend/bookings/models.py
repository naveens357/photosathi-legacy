"""
Booking models: a hirer (client or studio) books a creator for one shoot,
plus the payment records and deliverables attached to each booking.
"""

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.contrib.postgres.indexes import GinIndex
from django.db import models

from creators.choices import DISTRICT_CHOICES
from creators.models import CreatorProfile, Package


class QuoteRequest(models.Model):
    """
    One brief sent to two or three creators at once to compare prices
    (D-063).

    Each creator gets an ordinary booking request linked here, with the
    client's budget as the offer. Creators answer with their own price (a
    counter-offer) or decline; the client accepts one price, and the
    other open requests are then cancelled automatically.
    """

    client = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="quotes"
    )
    event_date = models.DateField()
    event_district = models.CharField(max_length=40)
    event_location = models.CharField(max_length=200)
    details = models.TextField(max_length=2000, blank=True)
    budget_npr = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        """Client and date, for the admin."""
        return f"Quote by {self.client} for {self.event_date}"


class Booking(models.Model):
    """
    A booking moving through the states in README §3 (D-018):

        requested -> confirmed | declined | countered
        countered -> confirmed | declined
        confirmed -> delivered -> completed
        requested / countered / confirmed -> cancelled

    The hirer (`client`) is a Client, or a studio hiring a freelancer
    (D-025). A studio's freelance booking can point to the client job it
    is for through `for_booking`, so the studio sees its crew per job.

    Prices are whole NPR. `offered_price_npr` is what the client proposed,
    `counter_price_npr` the creator's counter-offer, and
    `agreed_price_npr` the price both sides confirmed.
    """

    class Status(models.TextChoices):
        """Every state a booking can be in."""

        REQUESTED = "requested", "Requested"
        COUNTERED = "countered", "Counter-offer"
        CONFIRMED = "confirmed", "Confirmed"
        DECLINED = "declined", "Declined"
        CANCELLED = "cancelled", "Cancelled"
        DELIVERED = "delivered", "Delivered"
        COMPLETED = "completed", "Completed"

    class ProjectRole(models.TextChoices):
        """What a hire does on a project (D-044)."""

        CONTENT = "content", "Content creator / influencer"
        PHOTOGRAPHER = "photographer", "Photographer"
        VIDEOGRAPHER = "videographer", "Videographer"
        EDITOR = "editor", "Editor"
        OTHER = "other", "Other"

    client = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,  # Keep booking history if someone leaves.
        related_name="bookings_made",
        # Clients, or studios (creator accounts) hiring freelancers (D-025).
        limit_choices_to={"role__in": ["client", "creator"]},
    )
    creator = models.ForeignKey(
        CreatorProfile, on_delete=models.PROTECT, related_name="bookings"
    )
    package = models.ForeignKey(
        Package, on_delete=models.SET_NULL, null=True, blank=True
    )
    for_booking = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="crew_bookings",
        help_text="The studio's client booking this freelancer is hired for.",
    )
    # D-044: the project this hire is for, and their part in it.
    # D-063: the quote request this booking is one answer to, if any.
    quote = models.ForeignKey(
        QuoteRequest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bookings",
    )
    # D-062: reminders already sent, so the daily job never repeats one.
    reminded_shoot = models.BooleanField(default=False)
    reminded_overdue = models.BooleanField(default=False)
    project = models.ForeignKey(
        "projects.Project",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bookings",
    )
    project_role = models.CharField(
        max_length=15, choices=ProjectRole.choices, blank=True
    )
    # The first shoot day. Kept so ordering, insights and old code that
    # think in one date keep working; save() sets it from event_dates.
    event_date = models.DateField()
    # D-068: every day of the job, sorted (one day for most bookings; a
    # three-day wedding is one booking with three dates).
    event_dates = ArrayField(models.DateField(), default=list, blank=True)
    event_district = models.CharField(max_length=30, choices=DISTRICT_CHOICES)
    event_location = models.CharField(max_length=200)
    details = models.TextField(max_length=2000, blank=True)

    offered_price_npr = models.PositiveIntegerField()
    counter_price_npr = models.PositiveIntegerField(null=True, blank=True)
    counter_note = models.CharField(max_length=500, blank=True)
    agreed_price_npr = models.PositiveIntegerField(null=True, blank=True)

    # D-007: finished photos/videos are shared as a cloud folder link.
    delivery_link = models.URLField(blank=True)
    delivery_note = models.CharField(max_length=500, blank=True)

    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.REQUESTED, db_index=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        # D-076: the calendar checks ("is any of these days taken?") search
        # inside event_dates; a GIN index answers them without reading
        # every booking.
        indexes = [GinIndex(fields=["event_dates"], name="booking_event_dates_gin")]

    def __str__(self) -> str:
        """Short summary for the admin."""
        return (
            f"Booking #{self.pk}: {self.client} -> {self.creator.user} ({self.status})"
        )

    def save(self, *args, **kwargs) -> None:
        """
        Keep the two date fields in step (D-068): `event_dates` sorted
        without repeats, and `event_date` its first day. Code that only
        sets `event_date` (older callers, quotes) gets a one-day list.
        """
        days = sorted(set(self.event_dates or [])) or [self.event_date]
        self.event_dates = days
        self.event_date = days[0]
        super().save(*args, **kwargs)

    @property
    def last_date(self):
        """The final shoot day; work can be delivered after it."""
        return (self.event_dates or [self.event_date])[-1]


class Payment(models.Model):
    """
    A payment one side says was made for a booking (D-026).

    PhotoSathi moves no money (D-010): these are records, like a shared
    receipt book. Either side records a payment; the other side confirms
    it, so both agree on what has been paid. Used for client -> studio and
    studio -> freelancer payments alike.
    """

    class Method(models.TextChoices):
        """How the money was paid."""

        CASH = "cash", "Cash"
        ESEWA = "esewa", "eSewa"
        KHALTI = "khalti", "Khalti"
        BANK = "bank", "Bank transfer"
        OTHER = "other", "Other"

    booking = models.ForeignKey(
        Booking, on_delete=models.CASCADE, related_name="payments"
    )
    amount_npr = models.PositiveIntegerField()
    method = models.CharField(max_length=10, choices=Method.choices)
    paid_on = models.DateField()
    note = models.CharField(max_length=200, blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    confirmed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["paid_on", "created_at"]

    def __str__(self) -> str:
        """Amount and booking, for the admin."""
        return f"NPR {self.amount_npr:,} for booking #{self.booking_id}"


class Deliverable(models.Model):
    """
    One promised piece of work on a booking, e.g. "400 edited photos"
    (D-026, playbook §8).

    The creator (provider) adds deliverables and moves them forward; the
    hirer approves them or asks for changes. A studio can assign a
    deliverable to one of its freelance crew bookings to track who is
    doing it.
    """

    class Status(models.TextChoices):
        """Progress of one deliverable."""

        TODO = "todo", "To do"
        IN_PROGRESS = "in_progress", "In progress"
        IN_REVIEW = "in_review", "Ready for review"
        CHANGES = "changes", "Changes requested"
        APPROVED = "approved", "Approved"

    booking = models.ForeignKey(
        Booking, on_delete=models.CASCADE, related_name="deliverables"
    )
    title = models.CharField(max_length=150)
    due_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.TODO
    )
    # Internal to the studio: which freelance booking is doing this work.
    assigned_to = models.ForeignKey(
        Booking,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_deliverables",
    )
    feedback = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["due_date", "created_at"]

    def __str__(self) -> str:
        """Title and status, for the admin."""
        return f"{self.title} ({self.get_status_display()})"


class BusyDate(models.Model):
    """
    A day a creator has marked as unavailable (D-037).

    Together with the creator's confirmed bookings, these days are shown
    as unavailable on their profile, and new booking requests for them are
    refused (see bookings/availability.py).
    """

    creator = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="busy_dates"
    )
    date = models.DateField()
    # Private to the creator, e.g. "Family wedding"; never shown publicly.
    note = models.CharField(max_length=120, blank=True)
    # D-078: set when the day is blocked by an outside job in the business
    # manager, so the day frees itself when the job moves or is cancelled.
    job = models.ForeignKey(
        "business.Job",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="busy_dates",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["date"]
        constraints = [
            models.UniqueConstraint(
                fields=["creator", "date"], name="one_busy_mark_per_day"
            )
        ]

    def __str__(self) -> str:
        """Creator and day, for the admin."""
        return f"{self.creator} busy on {self.date}"
