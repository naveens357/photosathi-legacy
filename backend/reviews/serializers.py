"""Serializers for writing and reading reviews."""

from rest_framework import serializers

from .models import MIN_COMMENT_LENGTH, Review


class ReviewSerializer(serializers.ModelSerializer):
    """A review as shown on a creator's profile, and the input to write one."""

    client_name = serializers.SerializerMethodField()
    package_title = serializers.CharField(
        source="booking.package.title", default=None, read_only=True
    )
    event_date = serializers.DateField(source="booking.event_date", read_only=True)
    comment = serializers.CharField(
        min_length=MIN_COMMENT_LENGTH,
        max_length=2000,
        error_messages={
            "min_length": (
                f"Please explain your rating in at least {MIN_COMMENT_LENGTH} "
                "characters, so other clients can learn from it."
            )
        },
    )

    class Meta:
        model = Review
        fields = [
            "id",
            "rating",
            "quality",
            "communication",
            "punctuality",
            "comment",
            "reply",
            "replied_at",
            "client_name",
            "package_title",
            "event_date",
            "created_at",
        ]
        # The reply is written by the creator through its own endpoint.
        read_only_fields = ["reply", "replied_at", "created_at"]

    def get_client_name(self, review: Review) -> str:
        """
        Client's first name and last initial, e.g. "Sita K.".

        Why: shows a real person wrote it while keeping their full name
        off a public page.
        """
        client = review.client
        if client.first_name:
            initial = f" {client.last_name[0]}." if client.last_name else ""
            return f"{client.first_name}{initial}"
        return "PhotoSathi client"

    def validate_rating(self, value: int) -> int:
        """
        Allow whole stars from 1 to 5 only.

        Raises:
            ValidationError: outside 1-5.
        """
        if not 1 <= value <= 5:
            raise serializers.ValidationError("Rating must be 1 to 5 stars.")
        return value
