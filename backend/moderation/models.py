"""
The Report model: a user flags a creator profile or a review for an admin.
"""

from django.conf import settings
from django.db import models

from creators.models import CreatorProfile
from reviews.models import Review


class Report(models.Model):
    """
    One report about exactly one creator profile or one review.

    Admins work through open reports in the Django admin (D-020).
    """

    class Reason(models.TextChoices):
        """Why the item was reported."""

        FAKE = "fake", "Fake or stolen work"
        SCAM = "scam", "Scam or payment problem"
        HARASSMENT = "harassment", "Harassment or abuse"
        INAPPROPRIATE = "inappropriate", "Inappropriate content"
        NO_SHOW = "no_show", "Didn't show up or didn't deliver"
        OTHER = "other", "Something else"

    class Status(models.TextChoices):
        """Where the report is in the admin's queue."""

        OPEN = "open", "Open"
        RESOLVED = "resolved", "Resolved (action taken)"
        DISMISSED = "dismissed", "Dismissed (no action)"

    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports"
    )
    creator = models.ForeignKey(
        CreatorProfile,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="reports",
    )
    review = models.ForeignKey(
        Review, on_delete=models.CASCADE, null=True, blank=True, related_name="reports"
    )
    # D-062: a problem with one booking (a no-show, a payment dispute).
    booking = models.ForeignKey(
        "bookings.Booking",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="reports",
    )
    reason = models.CharField(max_length=20, choices=Reason.choices)
    details = models.TextField(max_length=2000, blank=True)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.OPEN, db_index=True
    )
    admin_note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            # Exactly one target, so every report clearly points at one thing.
            models.CheckConstraint(
                condition=(
                    models.Q(
                        creator__isnull=False, review__isnull=True, booking__isnull=True
                    )
                    | models.Q(
                        creator__isnull=True, review__isnull=False, booking__isnull=True
                    )
                    | models.Q(
                        creator__isnull=True, review__isnull=True, booking__isnull=False
                    )
                ),
                name="report_has_exactly_one_target",
            )
        ]

    def __str__(self) -> str:
        """Short summary for the admin list."""
        if self.creator_id:
            target = f"creator {self.creator_id}"
        elif self.review_id:
            target = f"review {self.review_id}"
        else:
            target = f"booking {self.booking_id}"
        return f"{self.get_reason_display()} - {target}"
