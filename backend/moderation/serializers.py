"""Serializer for submitting a report."""

from rest_framework import serializers

from .models import Report


class ReportSerializer(serializers.ModelSerializer):
    """A user's report about one creator profile, review or booking."""

    class Meta:
        model = Report
        fields = [
            "id",
            "creator",
            "review",
            "booking",
            "reason",
            "details",
            "status",
            "created_at",
        ]
        # SECURITY: the reporter can't set or change the outcome.
        read_only_fields = ["status", "created_at"]

    def validate(self, attrs: dict) -> dict:
        """
        Require exactly one target, and only your own bookings.

        Raises:
            ValidationError: not exactly one of `creator`, `review` and
                `booking`, or a booking the reporter isn't part of.
        """
        targets = [attrs.get(name) for name in ("creator", "review", "booking")]
        if sum(1 for target in targets if target) != 1:
            raise serializers.ValidationError(
                "Report one thing: a creator, a review or a booking."
            )
        booking = attrs.get("booking")
        user = self.context["request"].user
        # SECURITY (D-062): only the booking's two sides can report it, so a
        # stranger can't learn about or flood someone else's booking.
        if booking is not None and user.pk not in (
            booking.client_id,
            booking.creator.user_id,
        ):
            raise serializers.ValidationError({"booking": "Not your booking."})
        return attrs
