"""
Serializers for bookings, payment records and deliverables.
"""

from django.utils import timezone
from rest_framework import serializers

from accounts.models import User
from config.limits import MAX_NPR, check_npr, latest_date
from creators.models import CANCELLATION_TEXT, CreatorProfile, Package
from creators.setup import listed
from projects.models import Project

from .availability import check_all_available
from .models import Booking, BusyDate, Deliverable, Payment
from .progress import allowed_moves, payment_totals
from .services import CREATOR, allowed_actions, role_in_booking

# A freelancer can be hired for a client job that is still going ahead.
OPEN_STATUSES = (
    Booking.Status.REQUESTED,
    Booking.Status.COUNTERED,
    Booking.Status.CONFIRMED,
)


def person_name(user: User) -> str:
    """
    How a person is named on a booking: a studio by its business name
    (D-025), a client hiring for a business by that business (D-070),
    anyone else by full name or the first part of their email.
    """
    profile = getattr(user, "creator_profile", None) if user.is_creator else None
    if profile is not None:
        return profile.display_name
    if user.business_name:
        return user.business_name
    return user.get_full_name() or user.email.split("@")[0]


# D-068: the most days one booking can cover (a long wedding or a tour).
MAX_BOOKING_DAYS = 14


class BookingCreateSerializer(serializers.ModelSerializer):
    """
    A booking request from a client, or from a studio hiring a freelancer.

    If a package is chosen and no price is offered, the package price is
    used as the offer. A studio may link the request to one of its own
    client jobs with `for_booking` (D-025).
    """

    creator = serializers.PrimaryKeyRelatedField(
        # SECURITY: only active creators with a finished profile (D-045)
        # can be booked.
        queryset=listed(
            CreatorProfile.objects.filter(
                user__is_active=True, user__role=User.Role.CREATOR
            )
        )
    )
    package = serializers.PrimaryKeyRelatedField(
        queryset=Package.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    for_booking = serializers.PrimaryKeyRelatedField(
        queryset=Booking.objects.filter(status__in=OPEN_STATUSES),
        required=False,
        allow_null=True,
    )
    offered_price_npr = serializers.IntegerField(
        min_value=1, max_value=MAX_NPR, required=False
    )
    project = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.filter(status=Project.Status.OPEN),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Booking
        fields = [
            "id",
            "creator",
            "package",
            "for_booking",
            "project",
            "project_role",
            "event_date",
            "event_dates",
            "event_district",
            "event_location",
            "details",
            "offered_price_npr",
        ]
        extra_kwargs = {"event_date": {"required": False}}

    def validate_event_dates(self, value: list) -> list:
        """
        D-068: one to MAX_BOOKING_DAYS different days, each a valid date.

        Raises:
            ValidationError: too many days.
        """
        days = sorted(set(value))
        if len(days) > MAX_BOOKING_DAYS:
            raise serializers.ValidationError(
                f"Choose at most {MAX_BOOKING_DAYS} days in one booking."
            )
        for day in days:
            self.validate_event_date(day)
        return days

    def validate_event_date(self, value):
        """
        Only future dates can be booked.

        Raises:
            ValidationError: the date is today or earlier.
        """
        if value <= timezone.localdate():
            raise serializers.ValidationError("Choose a date after today.")
        if value > latest_date():  # D-050: no year-9999 bookings.
            raise serializers.ValidationError(
                "Choose a date within the next two years."
            )
        return value

    def validate(self, attrs: dict) -> dict:
        """
        Check who is booking whom, the package and the price.

        Raises:
            ValidationError: booking yourself, someone else's package, a
                client job that isn't yours, no package and no
                price, a day the creator isn't available (D-037), or
                a repeat of a request still waiting for an answer.
        """
        user = self.context["request"].user
        creator = attrs["creator"]
        if creator.user_id == user.pk:
            raise serializers.ValidationError({"creator": "You can't book yourself."})
        package = attrs.get("package")
        if package and package.creator_id != creator.pk:
            raise serializers.ValidationError(
                {"package": "This package belongs to another creator."}
            )
        job = attrs.get("for_booking")
        # SECURITY: a studio can only attach crew to its *own* client jobs.
        if job is not None and job.creator.user_id != user.pk:
            raise serializers.ValidationError(
                {"for_booking": "Choose one of your own client bookings."}
            )
        project = attrs.get("project")
        # SECURITY: people can only hire into their own projects (D-044).
        if project is not None:
            if project.owner_id != user.pk:
                raise serializers.ValidationError(
                    {"project": "Choose one of your own projects."}
                )
            if not attrs.get("project_role"):
                raise serializers.ValidationError(
                    {"project_role": "Say what this person will do on the project."}
                )
        else:
            attrs["project_role"] = ""
        # D-068: one or more days; the old single `event_date` still works.
        days = attrs.get("event_dates") or (
            [attrs["event_date"]] if attrs.get("event_date") else []
        )
        if not days:
            raise serializers.ValidationError(
                {"event_dates": "Choose at least one shoot day."}
            )
        attrs["event_dates"] = days
        attrs["event_date"] = days[0]
        check_all_available(creator, days)
        # A double-click or a resend would otherwise leave the creator with
        # two identical requests to answer (D-050).
        if Booking.objects.filter(
            client=user,
            creator=creator,
            event_dates__overlap=days,
            project=project,
            status__in=[Booking.Status.REQUESTED, Booking.Status.COUNTERED],
        ).exists():
            raise serializers.ValidationError(
                {
                    "event_date": "You already have a request with this creator "
                    "for one of these days. Check your bookings."
                }
            )
        if "offered_price_npr" not in attrs:
            if not package:
                raise serializers.ValidationError(
                    {"offered_price_npr": "Choose a package or offer a price."}
                )
            # A day rate is charged for each day booked (D-068).
            per_day = package.rate_type == Package.RateType.DAY
            attrs["offered_price_npr"] = package.price_npr * (
                len(days) if per_day else 1
            )
            check_npr(attrs["offered_price_npr"], "offered_price_npr")
        return attrs


class PaymentSerializer(serializers.ModelSerializer):
    """A payment record, with what the viewer may do with it (D-026)."""

    recorded_by_name = serializers.SerializerMethodField()
    recorded_by_me = serializers.SerializerMethodField()
    confirmed = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "amount_npr",
            "method",
            "paid_on",
            "note",
            "recorded_by_name",
            "recorded_by_me",
            "confirmed",
            "confirmed_at",
        ]
        read_only_fields = fields

    def get_recorded_by_name(self, payment: Payment) -> str:
        """Who recorded the payment."""
        return person_name(payment.recorded_by)

    def get_recorded_by_me(self, payment: Payment) -> bool:
        """True if the viewer recorded it (they may remove it until confirmed)."""
        return payment.recorded_by_id == self.context["request"].user.pk

    def get_confirmed(self, payment: Payment) -> bool:
        """True once the other side has confirmed it."""
        return payment.confirmed_at is not None


class DeliverableSerializer(serializers.ModelSerializer):
    """
    A deliverable and the moves the viewer may make on it (D-026).

    `assigned_to` (the freelance crew booking doing the work) is internal
    to the studio: it is only shown to the booking's creator.
    """

    status_label = serializers.CharField(source="get_status_display", read_only=True)
    moves = serializers.SerializerMethodField()
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=Booking.objects.all(), required=False, allow_null=True
    )
    assigned_name = serializers.SerializerMethodField()

    class Meta:
        model = Deliverable
        fields = [
            "id",
            "title",
            "due_date",
            "status",
            "status_label",
            "feedback",
            "assigned_to",
            "assigned_name",
            "moves",
            "updated_at",
        ]
        read_only_fields = ["status", "feedback", "updated_at"]

    def validate_due_date(self, value):
        """
        No due dates more than two years ahead (D-050).

        Raises:
            ValidationError: the date is too far in the future.
        """
        if value is not None and value > latest_date():
            raise serializers.ValidationError(
                "Choose a date within the next two years."
            )
        return value

    def _viewer_is_provider(self, deliverable: Deliverable) -> bool:
        """True if the viewer is the creator doing this booking."""
        user = self.context["request"].user
        return role_in_booking(deliverable.booking, user) == CREATOR

    def get_moves(self, deliverable: Deliverable) -> list[dict]:
        """Status buttons the viewer may press, with their labels."""
        user = self.context["request"].user
        labels = dict(Deliverable.Status.choices)
        return [
            {"status": status, "label": labels[status]}
            for status in allowed_moves(deliverable, user)
        ]

    def get_assigned_name(self, deliverable: Deliverable) -> str | None:
        """Freelancer doing the work, shown to the studio only."""
        if deliverable.assigned_to is None or not self._viewer_is_provider(deliverable):
            return None
        return deliverable.assigned_to.creator.display_name

    def to_representation(self, deliverable: Deliverable) -> dict:
        """Hide the internal assignment from the hirer."""
        data = super().to_representation(deliverable)
        if not self._viewer_is_provider(deliverable):
            data["assigned_to"] = None
        return data


class BookingSerializer(serializers.ModelSerializer):
    """
    A booking as shown to its hirer or creator.

    `my_role` and `actions` tell the front end which side the viewer is on
    and which buttons to show (see services.allowed_actions). `money` and
    `progress` summarise payments and deliverables (D-026). `crew` lists
    the freelancers a studio hired for this job, shown to the studio only.
    """

    client_name = serializers.SerializerMethodField()
    hired_by_studio = serializers.SerializerMethodField()
    creator_name = serializers.SerializerMethodField()
    package_title = serializers.CharField(source="package.title", default=None)
    # D-062: the cancellation terms the client agreed to with the package.
    cancellation_text = serializers.SerializerMethodField()
    # D-063: tells a creator the client is comparing prices from several.
    is_quote = serializers.SerializerMethodField()
    for_booking_label = serializers.SerializerMethodField()
    project_title = serializers.SerializerMethodField()
    my_role = serializers.SerializerMethodField()
    actions = serializers.SerializerMethodField()
    has_review = serializers.SerializerMethodField()
    money = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()
    crew = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            "id",
            "status",
            "client_name",
            "hired_by_studio",
            "creator",
            "creator_name",
            "package",
            "package_title",
            "cancellation_text",
            "is_quote",
            "for_booking",
            "for_booking_label",
            "project",
            "project_title",
            "project_role",
            "event_date",
            "event_dates",
            "event_district",
            "event_location",
            "details",
            "offered_price_npr",
            "counter_price_npr",
            "counter_note",
            "agreed_price_npr",
            "delivery_link",
            "delivery_note",
            "created_at",
            "confirmed_at",
            "delivered_at",
            "completed_at",
            "my_role",
            "actions",
            "has_review",
            "money",
            "progress",
            "crew",
        ]
        read_only_fields = fields

    def get_is_quote(self, booking: Booking) -> bool:
        """True if this request is one of several for the same brief (D-063)."""
        return booking.quote_id is not None

    def get_cancellation_text(self, booking: Booking) -> str | None:
        """The package's cancellation policy in words, or None without one."""
        if booking.package is None:
            return None
        return CANCELLATION_TEXT[booking.package.cancellation_policy]

    def _viewer(self):
        """The signed-in user from the request context."""
        return self.context["request"].user

    def get_client_name(self, booking: Booking) -> str:
        """The hirer: a client's name or a studio's business name."""
        return person_name(booking.client)

    def get_hired_by_studio(self, booking: Booking) -> bool:
        """True if a studio hired this creator as a freelancer (D-025)."""
        return booking.client.is_studio

    def get_creator_name(self, booking: Booking) -> str:
        """The creator's display name (business name for studios)."""
        return booking.creator.display_name

    def get_project_title(self, booking: Booking) -> str | None:
        """The project this hire belongs to (D-044), if any."""
        return booking.project.title if booking.project_id else None

    def get_for_booking_label(self, booking: Booking) -> str | None:
        """
        Short description of the client job, shown to the studio only.

        SECURITY: the freelancer sees that they were hired by the studio,
        but not the studio's client's name or price.
        """
        job = booking.for_booking
        if job is None or job.creator.user_id != self._viewer().pk:
            return None
        return f"{person_name(job.client)}, {job.event_date:%d %b %Y}"

    def get_my_role(self, booking: Booking) -> str | None:
        """Whether the viewer is this booking's hirer ("client") or creator."""
        return role_in_booking(booking, self._viewer())

    def get_actions(self, booking: Booking) -> list[dict]:
        """Buttons the viewer may press right now."""
        return allowed_actions(booking, self._viewer())

    def get_has_review(self, booking: Booking) -> bool:
        """True once the hirer has reviewed this booking (D-009)."""
        return hasattr(booking, "review")

    def get_money(self, booking: Booking) -> dict:
        """Agreed price, paid so far, confirmed part and balance (D-026)."""
        return payment_totals(booking)

    def get_progress(self, booking: Booking) -> dict:
        """How many deliverables are approved out of the total."""
        deliverables = list(booking.deliverables.all())
        return {
            "total": len(deliverables),
            "approved": sum(
                d.status == Deliverable.Status.APPROVED for d in deliverables
            ),
        }

    def get_crew(self, booking: Booking) -> list[dict]:
        """
        Freelancers hired for this job, with their status and payments.

        SECURITY: only the studio (this booking's creator) sees its crew;
        the client never sees what the studio pays its freelancers.
        """
        if booking.creator.user_id != self._viewer().pk:
            return []
        return [
            {
                "id": crew.pk,
                "creator_name": crew.creator.display_name,
                "status": crew.status,
                "money": payment_totals(crew),
            }
            for crew in booking.crew_bookings.all()
        ]


class BusyDateSerializer(serializers.ModelSerializer):
    """A day the signed-in creator marked as busy (D-037)."""

    class Meta:
        model = BusyDate
        fields = ["id", "date", "note"]

    def validate_date(self, value):
        """
        Only today up to two years ahead can be marked (D-050).

        Raises:
            ValidationError: the date is in the past or too far ahead.
        """
        if value < timezone.localdate():
            raise serializers.ValidationError("Choose today or a later date.")
        if value > latest_date():
            raise serializers.ValidationError(
                "Choose a date within the next two years."
            )
        return value
