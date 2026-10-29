"""
Availability rules (D-037): which days a creator can still be booked.

A day is unavailable when the creator marked it busy, or when they already
have a confirmed booking that day. Requests for an unavailable day are
refused, and a creator can't confirm two bookings on the same day, so a
client is never double-booked by accident. Delivered and completed
bookings are in the past, so only confirmed ones count.
"""

from datetime import date, timedelta

from rest_framework.exceptions import ValidationError

from creators.models import CreatorProfile

from .models import Booking, BusyDate

# How far ahead the public calendar looks (about four months).
MAX_RANGE_DAYS = 120


def unavailable_dates(creator: CreatorProfile, start: date, end: date) -> list[date]:
    """
    Every unavailable day for `creator` from `start` to `end` inclusive.

    Returns:
        Sorted dates, without saying why: busy marks and bookings look the
        same publicly, so clients' plans stay private.
    """
    busy = BusyDate.objects.filter(
        creator=creator, date__gte=start, date__lte=end
    ).values_list("date", flat=True)
    booked = Booking.objects.filter(
        creator=creator,
        status=Booking.Status.CONFIRMED,
        event_date__gte=start,
        event_date__lte=end,
    ).values_list("event_date", flat=True)
    return sorted(set(busy) | set(booked))


def check_available(
    creator: CreatorProfile, day: date, exclude_booking: int | None = None
) -> None:
    """
    Refuse a day the creator can't take.

    Args:
        creator: the creator being booked.
        day: the shoot date.
        exclude_booking: the booking being confirmed, so it doesn't count
            against itself.

    Raises:
        ValidationError: the creator marked the day busy or already has a
            confirmed booking that day.
    """
    if BusyDate.objects.filter(creator=creator, date=day).exists():
        raise ValidationError(
            {"event_date": f"{creator.display_name} isn't available on this date."}
        )
    confirmed = Booking.objects.filter(
        creator=creator, status=Booking.Status.CONFIRMED, event_date=day
    )
    if exclude_booking is not None:
        confirmed = confirmed.exclude(pk=exclude_booking)
    if confirmed.exists():
        raise ValidationError(
            {
                "event_date": (
                    f"{creator.display_name} already has a confirmed booking on "
                    "this date."
                )
            }
        )


def date_range(start: date, days: int) -> tuple[date, date]:
    """`start` and the last day of a window of `days`, capped at MAX_RANGE_DAYS."""
    return start, start + timedelta(days=min(max(days, 1), MAX_RANGE_DAYS) - 1)
