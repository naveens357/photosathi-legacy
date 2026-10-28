"""Serializer for submitting a report."""

from rest_framework import serializers

from .models import Report


class ReportSerializer(serializers.ModelSerializer):
    """A user's report about one creator profile or one review."""

    class Meta:
        model = Report
        fields = [
            "id",
            "creator",
            "review",
            "reason",
            "details",
            "status",
            "created_at",
        ]
        # SECURITY: the reporter can't set or change the outcome.
        read_only_fields = ["status", "created_at"]

    def validate(self, attrs: dict) -> dict:
        """
        Require exactly one target.

        Raises:
            ValidationError: both or neither of `creator` and `review` given.
        """
        if bool(attrs.get("creator")) == bool(attrs.get("review")):
            raise serializers.ValidationError(
                "Report either a creator or a review, not both."
            )
        return attrs
