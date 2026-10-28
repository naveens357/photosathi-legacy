"""
The Booking model: one client hiring one creator for one shoot date.
"""

from django.conf import settings
from django.db import models

from creators.choices import DISTRICT_CHOICES
from creators.models import CreatorProfile, Package


class Booking(models.Model):
    """
    A booking moving through the states in README §3 (D-018):

        requested -> confirmed | declined | countered
        countered -> confirmed | declined
        confirmed -> delivered -> completed
        requested / countered / confirmed -> cancelled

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

    client = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,  # Keep booking history if someone leaves.
        related_name="bookings_made",
        limit_choices_to={"role": "client"},
    )
    creator = models.ForeignKey(
        CreatorProfile, on_delete=models.PROTECT, related_name="bookings"
    )
    package = models.ForeignKey(
        Package, on_delete=models.SET_NULL, null=True, blank=True
    )
    event_date = models.DateField()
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

    def __str__(self) -> str:
        """Short summary for the admin."""
        return (
            f"Booking #{self.pk}: {self.client} -> {self.creator.user} ({self.status})"
        )
