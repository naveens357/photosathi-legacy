"""
Business manager models (D-078).

Why this exists: clients book once and leave, but creators and studios
work on PhotoSathi for years. Giving them the tool they run their
business with (every job, including ones found outside the app, plus
their team, money and stock) is what keeps them here.

Ownership: every record belongs to one CreatorProfile (`owner`). The API
only ever reads and writes the signed-in creator's own records. Team
members linked to a PhotoSathi account may see and update the tasks
assigned to them, never the money.

Money is recorded, never moved (D-010): these are the owner's own books.
"""

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models

from bookings.models import Booking
from creators.choices import DISTRICT_CHOICES
from creators.models import Category, CreatorProfile, StudioMember


class Job(models.Model):
    """
    One piece of paid work: a shoot booked on PhotoSathi or one the owner
    got elsewhere (phone, Instagram, a walk-in).

    App bookings get a Job automatically once confirmed (see
    services.sync_app_jobs), so tasks, crew, stock and costs can be
    attached to every job the same way. Their price and payments still
    come from the booking; only outside jobs have their own.
    """

    class Status(models.TextChoices):
        """Where the job is."""

        ENQUIRY = "enquiry", "Enquiry"
        CONFIRMED = "confirmed", "Confirmed"
        EDITING = "editing", "Shot, now editing"
        DELIVERED = "delivered", "Delivered"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    owner = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="jobs"
    )
    # D-079: the client in the owner's client list (CRM).
    client = models.ForeignKey(
        "Client",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="jobs",
    )
    # D-079: automatic follow-ups already done for this job, so each
    # happens once (the review request, and the anniversary offer per year).
    review_asked = models.BooleanField(default=False)
    anniversary_year = models.PositiveSmallIntegerField(null=True, blank=True)
    # Set for jobs that came from a PhotoSathi booking.
    booking = models.OneToOneField(
        Booking,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="business_job",
    )
    title = models.CharField(max_length=150)
    client_name = models.CharField(max_length=120, blank=True)
    # Private to the owner, like the rest of their books.
    client_phone = models.CharField(max_length=30, blank=True)
    category = models.ForeignKey(
        Category, on_delete=models.SET_NULL, null=True, blank=True
    )
    event_dates = ArrayField(models.DateField(), default=list, blank=True)
    district = models.CharField(max_length=30, choices=DISTRICT_CHOICES, blank=True)
    location = models.CharField(max_length=200, blank=True)
    # Agreed price for outside jobs; app jobs use the booking's price.
    price_npr = models.PositiveIntegerField(null=True, blank=True)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.CONFIRMED
    )
    notes = models.TextField(max_length=2000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        """Job title and owner, for the admin."""
        return f"{self.title} ({self.owner})"

    @property
    def source(self) -> str:
        """ "app" for PhotoSathi bookings, "outside" for the rest."""
        return "app" if self.booking_id else "outside"


class MemberPay(models.Model):
    """
    How a studio pays one team member (D-078): a monthly salary for
    permanent staff, or a fee per job for freelancers.

    Kept apart from StudioMember so pay never leaks into anything public:
    the studio's public team list doesn't touch this table.
    """

    class PayType(models.TextChoices):
        """Permanent staff or freelancer."""

        SALARY = "salary", "Permanent (monthly salary)"
        PER_JOB = "per_job", "Freelancer (paid per job)"

    member = models.OneToOneField(
        StudioMember, on_delete=models.CASCADE, related_name="pay"
    )
    pay_type = models.CharField(
        max_length=10, choices=PayType.choices, default=PayType.PER_JOB
    )
    monthly_salary_npr = models.PositiveIntegerField(null=True, blank=True)
    default_fee_npr = models.PositiveIntegerField(null=True, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    joined_on = models.DateField(null=True, blank=True)

    def __str__(self) -> str:
        """Member and pay type, for the admin."""
        return f"{self.member} ({self.pay_type})"


class Assignment(models.Model):
    """
    A team member working on a job, in a role, with the fee agreed for it.

    Fees are what the studio owes; paying them is recorded as a
    Transaction with this member, so "owed" minus "paid" is always known.
    Salaried staff usually have no fee: their salary covers the job.
    """

    job = models.ForeignKey(Job, on_delete=models.CASCADE, related_name="assignments")
    member = models.ForeignKey(
        StudioMember, on_delete=models.CASCADE, related_name="assignments"
    )
    role = models.CharField(max_length=20, choices=StudioMember.Role.choices)
    fee_npr = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["job", "member", "role"], name="one_role_per_member_per_job"
            )
        ]

    def __str__(self) -> str:
        """Member, role and job, for the admin."""
        return f"{self.member} as {self.role} on {self.job}"


class Task(models.Model):
    """
    A to-do for the business, optionally on a job and for one member.

    `kind="deliverable"` marks promised work for the client ("40-page
    album", "highlight film"), so outside jobs track deliverables too;
    app bookings also keep their client-facing deliverables (D-026).
    """

    class Kind(models.TextChoices):
        """A task or a promised deliverable."""

        TASK = "task", "Task"
        DELIVERABLE = "deliverable", "Deliverable"
        # D-079: get back to a client ("call about the pre-wedding shoot").
        FOLLOW_UP = "follow_up", "Follow-up"

    class Status(models.TextChoices):
        """Progress."""

        TODO = "todo", "To do"
        DOING = "doing", "In progress"
        DONE = "done", "Done"

    owner = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="business_tasks"
    )
    job = models.ForeignKey(
        Job, on_delete=models.CASCADE, null=True, blank=True, related_name="tasks"
    )
    # D-079: the client a follow-up is about.
    client = models.ForeignKey(
        "Client",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="tasks",
    )
    assignee = models.ForeignKey(
        StudioMember,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tasks",
    )
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.TASK)
    title = models.CharField(max_length=150)
    details = models.TextField(max_length=1000, blank=True)
    due_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=6, choices=Status.choices, default=Status.TODO)
    done_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["status", "due_date", "created_at"]
        indexes = [models.Index(fields=["owner", "status"])]

    def __str__(self) -> str:
        """Title and status, for the admin."""
        return f"{self.title} ({self.status})"


class StockItem(models.Model):
    """Something the business keeps in stock: albums, frames, prints, drives."""

    class Category(models.TextChoices):
        """What kind of stock."""

        ALBUM = "album", "Albums"
        FRAME = "frame", "Frames"
        PRINT = "print", "Print paper"
        STORAGE = "storage", "Pen drives and cards"
        PACKAGING = "packaging", "Boxes and packaging"
        OTHER = "other", "Other"

    owner = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="stock_items"
    )
    name = models.CharField(max_length=120)
    category = models.CharField(
        max_length=10, choices=Category.choices, default=Category.OTHER
    )
    unit = models.CharField(max_length=20, default="pcs")
    quantity = models.PositiveIntegerField(default=0)
    # Warn when the quantity falls to this or below.
    low_at = models.PositiveIntegerField(default=0)
    # Latest purchase cost per unit, used to cost stock used on jobs.
    unit_cost_npr = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["category", "name"]
        constraints = [
            models.UniqueConstraint(fields=["owner", "name"], name="unique_stock_name")
        ]

    def __str__(self) -> str:
        """Name and quantity, for the admin."""
        return f"{self.name}: {self.quantity} {self.unit}"

    @property
    def is_low(self) -> bool:
        """True when it's time to reorder."""
        return self.quantity <= self.low_at


class StockMovement(models.Model):
    """
    One change to a stock level: bought, used on a job, or corrected.

    Keeping every movement (not just the current quantity) means the
    owner can see where stock went and what each job really cost.
    """

    class Reason(models.TextChoices):
        """Why the quantity changed."""

        PURCHASE = "purchase", "Bought"
        USED = "used", "Used on a job"
        ADJUST = "adjust", "Correction (count, damage)"

    item = models.ForeignKey(
        StockItem, on_delete=models.CASCADE, related_name="movements"
    )
    change = models.IntegerField()  # + in, - out.
    reason = models.CharField(max_length=10, choices=Reason.choices)
    job = models.ForeignKey(
        Job,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_used",
    )
    # Cost per unit at the time, so later price changes don't rewrite history.
    unit_cost_npr = models.PositiveIntegerField(default=0)
    note = models.CharField(max_length=200, blank=True)
    date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-created_at"]

    def __str__(self) -> str:
        """Change and item, for the admin."""
        return f"{self.change:+d} {self.item.name} ({self.reason})"


class Transaction(models.Model):
    """
    One line in the books: money in or out, by category.

    Payments recorded on PhotoSathi bookings (D-026) are counted as well
    (see services.py), so they are not entered twice here.
    """

    class Kind(models.TextChoices):
        """Money in or out."""

        INCOME = "income", "Money in"
        EXPENSE = "expense", "Money out"

    class Category(models.TextChoices):
        """What the money was for."""

        JOB_PAYMENT = "job_payment", "Payment for a job"
        OTHER_INCOME = "other_income", "Other income"
        SALARY = "salary", "Staff salary"
        FREELANCER = "freelancer", "Freelancer fee"
        STOCK = "stock", "Stock (albums, frames…)"
        EQUIPMENT = "equipment", "Equipment and repairs"
        RENT = "rent", "Rent and bills"
        TRAVEL = "travel", "Travel and food"
        MARKETING = "marketing", "Marketing"
        OTHER = "other", "Other expense"

    INCOME_CATEGORIES = {Category.JOB_PAYMENT, Category.OTHER_INCOME}

    owner = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="transactions"
    )
    kind = models.CharField(max_length=7, choices=Kind.choices)
    category = models.CharField(max_length=12, choices=Category.choices)
    amount_npr = models.PositiveIntegerField()
    date = models.DateField()
    job = models.ForeignKey(
        Job,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="transactions",
    )
    member = models.ForeignKey(
        StudioMember,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payments_received",
    )
    # Salary month as "YYYY-MM", so payroll is never paid twice.
    pay_month = models.CharField(max_length=7, blank=True)
    note = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-created_at"]
        indexes = [models.Index(fields=["owner", "date"])]
        constraints = [
            models.UniqueConstraint(
                fields=["member", "pay_month"],
                condition=models.Q(category="salary") & ~models.Q(pay_month=""),
                name="one_salary_per_member_per_month",
            )
        ]

    def __str__(self) -> str:
        """Kind, amount and date, for the admin."""
        return f"{self.kind} NPR {self.amount_npr} on {self.date}"


class Client(models.Model):
    """
    Someone the owner has worked for or is talking to (D-079, the CRM).

    PhotoSathi clients are added by themselves from bookings (`user` set);
    others are added by hand or when an outside job names them. Notes and
    tags are private to the owner: the client never sees them.
    """

    owner = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="clients"
    )
    # Set for clients who booked through PhotoSathi.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    notes = models.TextField(max_length=3000, blank=True)
    # Short labels the owner chooses: "VIP", "repeat client", "referral".
    tags = ArrayField(models.CharField(max_length=30), default=list, blank=True)
    # The year of the last "check in with them" reminder (follow-ups).
    checkin_year = models.PositiveSmallIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "user"],
                condition=models.Q(user__isnull=False),
                name="one_client_per_app_user",
            )
        ]

    def __str__(self) -> str:
        """Name and owner, for the admin."""
        return f"{self.name} ({self.owner})"


class Document(models.Model):
    """
    A quote or an invoice the owner gives a client (D-079), downloadable
    as a PDF. Lines are kept as a list of {description, quantity,
    unit_price_npr}, so the document never changes when prices do.

    Marking an invoice paid records the money in the books once.
    """

    class Kind(models.TextChoices):
        """Quote (an offer) or invoice (a bill)."""

        QUOTE = "quote", "Quote"
        INVOICE = "invoice", "Invoice"

    class Status(models.TextChoices):
        """Where it stands."""

        DRAFT = "draft", "Draft"
        SENT = "sent", "Sent"
        ACCEPTED = "accepted", "Accepted"
        DECLINED = "declined", "Declined"
        PAID = "paid", "Paid"
        CANCELLED = "cancelled", "Cancelled"

    owner = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="documents"
    )
    kind = models.CharField(max_length=7, choices=Kind.choices)
    # "Q-2026-004" / "INV-2026-012", counted per owner, kind and year.
    number = models.CharField(max_length=20)
    client = models.ForeignKey(
        Client,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="documents",
    )
    job = models.ForeignKey(
        Job, on_delete=models.SET_NULL, null=True, blank=True, related_name="documents"
    )
    title = models.CharField(max_length=150)
    issue_date = models.DateField()
    # "Valid until" for a quote, "pay by" for an invoice.
    due_date = models.DateField(null=True, blank=True)
    items = models.JSONField(default=list)
    discount_npr = models.PositiveIntegerField(default=0)
    notes = models.TextField(max_length=2000, blank=True)
    status = models.CharField(
        max_length=9, choices=Status.choices, default=Status.DRAFT
    )
    # The money-in line recorded when the invoice was marked paid.
    payment = models.OneToOneField(
        Transaction, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-issue_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "number"], name="unique_document_number"
            )
        ]

    def __str__(self) -> str:
        """Number and title, for the admin."""
        return f"{self.number} {self.title}"

    @property
    def subtotal(self) -> int:
        """Sum of the lines, in NPR."""
        return sum(
            int(item.get("quantity", 0)) * int(item.get("unit_price_npr", 0))
            for item in self.items
        )

    @property
    def total(self) -> int:
        """What the client pays: lines minus the discount, never below 0."""
        return max(0, self.subtotal - self.discount_npr)


class FollowUpSettings(models.Model):
    """
    Which automatic follow-ups an owner wants (D-079). All on by default.

    - review_requests: after a PhotoSathi job is completed, the client gets
      an in-app reminder to review; for outside clients the owner gets a
      task to ask.
    - anniversaries: two weeks before the first anniversary (and each year
      after) of a wedding, engagement or pasni, a task to send an offer.
    - checkins: a client not seen for 11 months gets a "check in" task.
    """

    owner = models.OneToOneField(
        CreatorProfile, on_delete=models.CASCADE, related_name="followup_settings"
    )
    review_requests = models.BooleanField(default=True)
    anniversaries = models.BooleanField(default=True)
    checkins = models.BooleanField(default=True)

    def __str__(self) -> str:
        """Owner, for the admin."""
        return f"Follow-ups for {self.owner}"
