"""
Serializers for creating and showing bookings.
"""

from django.utils import timezone
from rest_framework import serializers

from accounts.models import User
from creators.models import CreatorProfile, Package

from .models import Booking
from .services import allowed_actions, role_in_booking


class BookingCreateSerializer(serializers.ModelSerializer):
    """
    A client's booking request.

    If a package is chosen and no price is offered, the package price is
    used as the offer.
    """

    creator = serializers.PrimaryKeyRelatedField(
        # SECURITY: only active Creator accounts can be booked.
        queryset=CreatorProfile.objects.filter(
            user__is_active=True, user__role=User.Role.CREATOR
        )
    )
    package = serializers.PrimaryKeyRelatedField(
        queryset=Package.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    offered_price_npr = serializers.IntegerField(min_value=1, required=False)

    class Meta:
        model = Booking
        fields = [
            "id",
            "creator",
            "package",
            "event_date",
            "event_district",
            "event_location",
            "details",
            "offered_price_npr",
        ]

    def validate_event_date(self, value):
        """
        Only future dates can be booked.

        Raises:
            ValidationError: the date is today or earlier.
        """
        if value <= timezone.localdate():
            raise serializers.ValidationError("Choose a date after today.")
        return value

    def validate(self, attrs: dict) -> dict:
        """
        Check the package belongs to the creator and fill in the price.

        Raises:
            ValidationError: the package is someone else's, or there is
                neither a package nor an offered price.
        """
        package = attrs.get("package")
        if package and package.creator_id != attrs["creator"].pk:
            raise serializers.ValidationError(
                {"package": "This package belongs to another creator."}
            )
        if "offered_price_npr" not in attrs:
            if not package:
                raise serializers.ValidationError(
                    {"offered_price_npr": "Choose a package or offer a price."}
                )
            attrs["offered_price_npr"] = package.price_npr
        return attrs


class BookingSerializer(serializers.ModelSerializer):
    """
    A booking as shown to its client or creator.

    `my_role` and `actions` tell the front end which side the viewer is on
    and which buttons to show (see services.allowed_actions).
    """

    client_name = serializers.SerializerMethodField()
    creator_name = serializers.SerializerMethodField()
    package_title = serializers.CharField(source="package.title", default=None)
    my_role = serializers.SerializerMethodField()
    actions = serializers.SerializerMethodField()
    has_review = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            "id",
            "status",
            "client_name",
            "creator",
            "creator_name",
            "package",
            "package_title",
            "event_date",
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
        ]
        read_only_fields = fields

    def _viewer(self):
        """The signed-in user from the request context."""
        return self.context["request"].user

    def get_client_name(self, booking: Booking) -> str:
        """Client's full name, or the first part of their email."""
        return booking.client.get_full_name() or booking.client.email.split("@")[0]

    def get_creator_name(self, booking: Booking) -> str:
        """Creator's full name, or the first part of their email."""
        user = booking.creator.user
        return user.get_full_name() or user.email.split("@")[0]

    def get_my_role(self, booking: Booking) -> str | None:
        """Whether the viewer is this booking's client or creator."""
        return role_in_booking(booking, self._viewer())

    def get_actions(self, booking: Booking) -> list[dict]:
        """Buttons the viewer may press right now."""
        return allowed_actions(booking, self._viewer())

    def get_has_review(self, booking: Booking) -> bool:
        """True once the client has reviewed this booking (D-009)."""
        return hasattr(booking, "review")
