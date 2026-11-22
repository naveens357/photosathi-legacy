"""
Serializers for the business manager (D-078).

SECURITY: every link to another record (a job, a team member) is checked
to belong to the signed-in owner, so nobody can attach their records to,
or read through, someone else's.
"""

from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from config.limits import MAX_DAYS_BACK, MAX_NPR, check_npr, latest_date
from creators.models import Category, StudioMember

from .crm import client_stats
from .models import (
    Assignment,
    Client,
    Document,
    FollowUpSettings,
    Job,
    MemberPay,
    StockItem,
    StockMovement,
    Task,
    Transaction,
)
from .services import WORKING_MEMBERS, job_money

MAX_JOB_DAYS = 30


def _owner(serializer):
    """The signed-in creator's profile, set by the view."""
    return serializer.context["owner"]


def _check_day(value, field: str):
    """Dates from three years back (old jobs) to two years ahead."""
    today = timezone.localdate()
    if value < today - timedelta(days=MAX_DAYS_BACK) or value > latest_date():
        raise serializers.ValidationError(
            {field: "Choose a date within three years back and two years ahead."}
        )
    return value


def member_name(member: StudioMember | None) -> str | None:
    """A team member's name, whether on PhotoSathi or listed by hand."""
    if member is None:
        return None
    return member.creator.display_name if member.creator_id else member.name


class OwnedJobField(serializers.PrimaryKeyRelatedField):
    """A job id that must be the owner's own."""

    def get_queryset(self):
        """SECURITY: only the owner's jobs can be linked."""
        return Job.objects.filter(owner=self.context["owner"])


class OwnedMemberField(serializers.PrimaryKeyRelatedField):
    """A team member id that must be on the owner's team and working."""

    def get_queryset(self):
        """SECURITY: only the owner's own active or listed members."""
        return StudioMember.objects.filter(
            studio=self.context["owner"], status__in=WORKING_MEMBERS
        )


class OwnedClientField(serializers.PrimaryKeyRelatedField):
    """A client id that must be in the owner's own list (D-079)."""

    def get_queryset(self):
        """SECURITY: only the owner's clients can be linked."""
        return Client.objects.filter(owner=self.context["owner"])


class JobSerializer(serializers.ModelSerializer):
    """A job with its money summary."""

    category = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=Category.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    category_name = serializers.CharField(source="category.name", read_only=True)
    source = serializers.CharField(read_only=True)
    money = serializers.SerializerMethodField()
    event_dates = serializers.ListField(
        child=serializers.DateField(), required=False, max_length=MAX_JOB_DAYS
    )
    # D-079: the client in the owner's list; when left out, the client
    # named on an outside job is found or added (crm.client_for_outside_job).
    client = OwnedClientField(required=False, allow_null=True)

    class Meta:
        model = Job
        fields = [
            "id",
            "source",
            "booking",
            "client",
            "title",
            "client_name",
            "client_phone",
            "category",
            "category_name",
            "event_dates",
            "district",
            "location",
            "price_npr",
            "status",
            "notes",
            "money",
            "created_at",
        ]
        read_only_fields = ["booking", "created_at"]

    def get_money(self, job: Job) -> dict:
        """Price, received, costs and profit (services.job_money)."""
        return job_money(job)

    def validate_title(self, value: str) -> str:
        """A job needs a name."""
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Give the job a name.")
        return value

    def validate_event_dates(self, value):
        """Sorted, no repeats, each within the allowed range."""
        days = sorted(set(value))
        for day in days:
            _check_day(day, "event_dates")
        return days

    def validate_price_npr(self, value):
        """D-050 money bounds."""
        return value if value is None else check_npr(value, "price_npr")

    def validate(self, attrs: dict) -> dict:
        """
        App jobs take their client, days and price from the booking, so
        only the notes and the owner's own "editing" step can change.
        """
        job = self.instance
        if job is not None and job.booking_id:
            locked = set(attrs) - {"notes", "status"}
            if locked:
                raise serializers.ValidationError(
                    {
                        "booking": "This job comes from a PhotoSathi booking; "
                        "change it on the booking."
                    }
                )
            if "status" in attrs and attrs["status"] not in (
                Job.Status.CONFIRMED,
                Job.Status.EDITING,
            ):
                raise serializers.ValidationError(
                    {"status": "Move a booking forward on the booking itself."}
                )
        return attrs


class AssignmentSerializer(serializers.ModelSerializer):
    """A member on a job, with their role and fee."""

    job = OwnedJobField()
    member = OwnedMemberField()
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = Assignment
        fields = ["id", "job", "member", "member_name", "role", "fee_npr"]

    def get_member_name(self, assignment: Assignment) -> str | None:
        """Who it is."""
        return member_name(assignment.member)

    def validate_fee_npr(self, value: int) -> int:
        """0 for salaried staff, otherwise within D-050 bounds."""
        return value if value == 0 else check_npr(value, "fee_npr")

    def validate(self, attrs: dict) -> dict:
        """One person once per role on a job."""
        job = attrs.get("job", getattr(self.instance, "job", None))
        member = attrs.get("member", getattr(self.instance, "member", None))
        role = attrs.get("role", getattr(self.instance, "role", None))
        clash = Assignment.objects.filter(job=job, member=member, role=role)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError(
                {"member": "They already have this role on the job."}
            )
        return attrs


class TaskSerializer(serializers.ModelSerializer):
    """A task or deliverable, for the owner."""

    job = OwnedJobField(required=False, allow_null=True)
    assignee = OwnedMemberField(required=False, allow_null=True)
    job_title = serializers.CharField(source="job.title", read_only=True)
    assignee_name = serializers.SerializerMethodField()
    # D-079: follow-ups are about a client.
    client = OwnedClientField(required=False, allow_null=True)
    client_name = serializers.CharField(source="client.name", read_only=True)

    class Meta:
        model = Task
        fields = [
            "id",
            "job",
            "job_title",
            "client",
            "client_name",
            "assignee",
            "assignee_name",
            "kind",
            "title",
            "details",
            "due_date",
            "status",
            "done_at",
            "created_at",
        ]
        read_only_fields = ["done_at", "created_at"]

    def get_assignee_name(self, task: Task) -> str | None:
        """Who it is for."""
        return member_name(task.assignee)

    def validate_title(self, value: str) -> str:
        """A task needs a name."""
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Say what needs doing.")
        return value

    def validate_due_date(self, value):
        """Within the allowed range."""
        return value if value is None else _check_day(value, "due_date")


class MyTaskSerializer(serializers.ModelSerializer):
    """
    A task as the member it's assigned to sees it: what, when, for whom.
    Only the status can be changed; no money is shown.
    """

    studio = serializers.CharField(source="owner.display_name", read_only=True)
    job_title = serializers.CharField(source="job.title", read_only=True)
    job_dates = serializers.ListField(
        source="job.event_dates", child=serializers.DateField(), read_only=True
    )

    class Meta:
        model = Task
        fields = [
            "id",
            "studio",
            "job_title",
            "job_dates",
            "kind",
            "title",
            "details",
            "due_date",
            "status",
            "done_at",
        ]
        read_only_fields = [f for f in fields if f != "status"]


class TransactionSerializer(serializers.ModelSerializer):
    """One line in the owner's books."""

    job = OwnedJobField(required=False, allow_null=True)
    member = OwnedMemberField(required=False, allow_null=True)
    job_title = serializers.CharField(source="job.title", read_only=True)
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = Transaction
        fields = [
            "id",
            "kind",
            "category",
            "amount_npr",
            "date",
            "job",
            "job_title",
            "member",
            "member_name",
            "pay_month",
            "note",
            "created_at",
        ]
        read_only_fields = ["pay_month", "created_at"]
        # DRF would turn the one-salary-per-month rule into "member is
        # required" for every line. That rule only concerns payroll, which
        # checks it itself (services.run_payroll).
        validators = []

    def get_member_name(self, line: Transaction) -> str | None:
        """Who was paid, if anyone."""
        return member_name(line.member)

    def validate_amount_npr(self, value: int) -> int:
        """D-050 money bounds."""
        return check_npr(value, "amount_npr")

    def validate_date(self, value):
        """Within the allowed range."""
        return _check_day(value, "date")

    def validate(self, attrs: dict) -> dict:
        """Money in uses income categories, money out the others."""
        kind = attrs.get("kind", getattr(self.instance, "kind", None))
        category = attrs.get("category", getattr(self.instance, "category", None))
        income = category in Transaction.INCOME_CATEGORIES
        if (kind == Transaction.Kind.INCOME) != income:
            raise serializers.ValidationError(
                {"category": "That category doesn't match money in or out."}
            )
        return attrs


class StockItemSerializer(serializers.ModelSerializer):
    """A stock item; the quantity changes only through movements."""

    is_low = serializers.BooleanField(read_only=True)

    class Meta:
        model = StockItem
        fields = [
            "id",
            "name",
            "category",
            "unit",
            "quantity",
            "low_at",
            "unit_cost_npr",
            "is_low",
        ]

    def validate_name(self, value: str) -> str:
        """Unique per owner, so "A4 frame" isn't listed twice."""
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Name the item.")
        clash = StockItem.objects.filter(owner=_owner(self), name__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError(
                "You already have an item with this name."
            )
        return value

    def validate_unit_cost_npr(self, value: int) -> int:
        """0 when unknown, otherwise within D-050 bounds."""
        return value if value == 0 else check_npr(value, "unit_cost_npr")

    def update(self, instance, validated_data):
        """The quantity changes through movements, so history stays complete."""
        validated_data.pop("quantity", None)
        return super().update(instance, validated_data)


class StockMoveSerializer(serializers.Serializer):
    """Input for one stock movement."""

    reason = serializers.ChoiceField(choices=StockMovement.Reason.choices)
    quantity = serializers.IntegerField(
        min_value=1, max_value=100_000, required=False, default=1
    )
    # Corrections only: + found / - damaged, lost or counted short.
    change = serializers.IntegerField(
        min_value=-100_000, max_value=100_000, required=False
    )
    job = OwnedJobField(required=False, allow_null=True)
    unit_cost_npr = serializers.IntegerField(min_value=0, required=False)
    note = serializers.CharField(max_length=200, required=False, allow_blank=True)
    date = serializers.DateField(required=False)

    def validate_unit_cost_npr(self, value: int) -> int:
        """D-050 money bounds."""
        return value if value == 0 else check_npr(value, "unit_cost_npr")

    def validate_date(self, value):
        """Within the allowed range."""
        return _check_day(value, "date")


class StockMovementSerializer(serializers.ModelSerializer):
    """A past movement, for an item's history."""

    job_title = serializers.CharField(source="job.title", read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "change",
            "reason",
            "job",
            "job_title",
            "unit_cost_npr",
            "note",
            "date",
        ]


class MemberPaySerializer(serializers.ModelSerializer):
    """How one team member is paid (owner only, never public)."""

    class Meta:
        model = MemberPay
        fields = [
            "pay_type",
            "monthly_salary_npr",
            "default_fee_npr",
            "phone",
            "joined_on",
        ]

    def validate_monthly_salary_npr(self, value):
        """D-050 money bounds."""
        return value if value is None else check_npr(value, "monthly_salary_npr")

    def validate_default_fee_npr(self, value):
        """D-050 money bounds."""
        return value if value is None else check_npr(value, "default_fee_npr")


# ---------------------------------------------------------------------------
# CRM (D-079)
# ---------------------------------------------------------------------------

MAX_TAGS = 10
MAX_LINES = 50


class ClientSerializer(serializers.ModelSerializer):
    """A client with their history in numbers."""

    stats = serializers.SerializerMethodField()
    on_photosathi = serializers.SerializerMethodField()

    class Meta:
        model = Client
        fields = [
            "id",
            "name",
            "phone",
            "email",
            "notes",
            "tags",
            "on_photosathi",
            "stats",
            "created_at",
        ]
        read_only_fields = ["created_at"]

    def get_stats(self, client: Client) -> dict:
        """Jobs, spend, received, first and last shoot (crm.client_stats)."""
        return client_stats(client)

    def get_on_photosathi(self, client: Client) -> bool:
        """True for clients who booked through PhotoSathi."""
        return client.user_id is not None

    def validate_name(self, value: str) -> str:
        """A client needs a name."""
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter the client's name.")
        return value

    def validate_tags(self, value: list[str]) -> list[str]:
        """Up to 10 short tags, trimmed, without repeats (case ignored)."""
        tags: list[str] = []
        for tag in value:
            tag = str(tag).strip()[:30]
            if tag and tag.lower() not in {t.lower() for t in tags}:
                tags.append(tag)
        if len(tags) > MAX_TAGS:
            raise serializers.ValidationError(f"Use up to {MAX_TAGS} tags.")
        return tags


class DocumentSerializer(serializers.ModelSerializer):
    """A quote or invoice with its totals."""

    client = OwnedClientField(required=False, allow_null=True)
    job = OwnedJobField(required=False, allow_null=True)
    client_name = serializers.CharField(source="client.name", read_only=True)
    job_title = serializers.CharField(source="job.title", read_only=True)
    subtotal = serializers.IntegerField(read_only=True)
    total = serializers.IntegerField(read_only=True)

    class Meta:
        model = Document
        fields = [
            "id",
            "kind",
            "number",
            "client",
            "client_name",
            "job",
            "job_title",
            "title",
            "issue_date",
            "due_date",
            "items",
            "discount_npr",
            "subtotal",
            "total",
            "notes",
            "status",
            "created_at",
        ]
        read_only_fields = ["number", "created_at"]

    def validate_title(self, value: str) -> str:
        """What the quote or invoice is for."""
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Say what this is for.")
        return value

    def validate_issue_date(self, value):
        """Within the allowed range."""
        return _check_day(value, "issue_date")

    def validate_due_date(self, value):
        """Within the allowed range."""
        return value if value is None else _check_day(value, "due_date")

    def validate_items(self, value) -> list[dict]:
        """
        1 to 50 lines of {description, quantity, unit_price_npr}, cleaned,
        so nothing else is ever stored or printed.
        """
        if not isinstance(value, list) or not value:
            raise serializers.ValidationError("Add at least one line.")
        if len(value) > MAX_LINES:
            raise serializers.ValidationError(f"Use up to {MAX_LINES} lines.")
        lines = []
        for item in value:
            if not isinstance(item, dict):
                raise serializers.ValidationError(
                    "Each line needs a description, quantity and price."
                )
            description = str(item.get("description", "")).strip()[:200]
            try:
                quantity = int(item.get("quantity", 1))
                price = int(item.get("unit_price_npr", 0))
            except (TypeError, ValueError) as error:
                raise serializers.ValidationError(
                    "Quantities and prices are whole numbers."
                ) from error
            if (
                not description
                or not 1 <= quantity <= 10_000
                or not 0 <= price <= MAX_NPR
            ):
                raise serializers.ValidationError(
                    "Each line needs a description, a quantity of 1 or more "
                    "and a price."
                )
            lines.append(
                {
                    "description": description,
                    "quantity": quantity,
                    "unit_price_npr": price,
                }
            )
        return lines

    def validate_discount_npr(self, value: int) -> int:
        """Within D-050 bounds (0 for none)."""
        return value if value == 0 else check_npr(value, "discount_npr")

    def validate(self, attrs: dict) -> dict:
        """
        Paid is set with the "mark paid" action, which also records the
        money; a paid invoice's lines can no longer change.
        """
        if attrs.get("status") == Document.Status.PAID:
            raise serializers.ValidationError(
                {"status": 'Use "Mark paid" to record the payment.'}
            )
        if (
            self.instance
            and self.instance.status == Document.Status.PAID
            and set(attrs) - {"notes"}
        ):
            raise serializers.ValidationError(
                {"status": "This invoice is paid and can't be changed."}
            )
        kind = attrs.get("kind", getattr(self.instance, "kind", None))
        status = attrs.get("status")
        if (
            status in (Document.Status.ACCEPTED, Document.Status.DECLINED)
            and kind != Document.Kind.QUOTE
        ):
            raise serializers.ValidationError(
                {"status": "Only quotes are accepted or declined."}
            )
        return attrs


class FollowUpSettingsSerializer(serializers.ModelSerializer):
    """Which automatic follow-ups the owner wants."""

    class Meta:
        model = FollowUpSettings
        fields = ["review_requests", "anniversaries", "checkins"]
