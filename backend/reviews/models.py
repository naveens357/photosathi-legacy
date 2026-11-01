"""
The Review model: one review per completed booking (D-009).
"""

from django.conf import settings
from django.core.validators import (
    MaxValueValidator,
    MinLengthValidator,
    MinValueValidator,
)
from django.db import models

from bookings.models import Booking
from creators.models import CreatorProfile

MIN_COMMENT_LENGTH = 30  # D-009: a reason long enough to help other clients.


class Review(models.Model):
    """
    A client's 1-5 star rating of a creator, with a compulsory reason.

    `creator` and `client` repeat what the booking already says. They are
    stored so search can average a creator's ratings without joining
    through bookings (D-017).
    """

    # One-to-one: the database itself refuses a second review per booking.
    booking = models.OneToOneField(
        Booking, on_delete=models.CASCADE, related_name="review"
    )
    creator = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="reviews"
    )
    client = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews"
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    comment = models.TextField(
        max_length=2000, validators=[MinLengthValidator(MIN_COMMENT_LENGTH)]
    )
    # D-062: optional part ratings, so a client can say "great photos, late
    # delivery" in numbers. Old reviews and quick reviewers leave them empty.
    quality = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    communication = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    punctuality = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    # D-062: the creator's one public answer, shown under the review.
    reply = models.TextField(max_length=1000, blank=True)
    replied_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            # Backs up the validators at database level, so even admin
            # scripts can't store an out-of-range rating.
            models.CheckConstraint(
                condition=models.Q(rating__gte=1, rating__lte=5),
                name="review_rating_1_to_5",
            )
        ]

    def __str__(self) -> str:
        """Short summary for the admin."""
        return f"{self.rating}★ for {self.creator.user} by {self.client}"
