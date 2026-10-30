"""
Sensible bounds for money and dates typed into PhotoSathi (D-050).

Every NPR amount and every future date a person types is checked against
these, so nonsense values such as NPR 1,000,000,000,000 or the year 9999
get a clear message instead of a server error or a broken calendar. The
database's integer columns stop at about 2.1 billion; the NPR cap is far
below that and far above any real shoot.
"""

from datetime import date, timedelta

from django.utils import timezone
from rest_framework.exceptions import ValidationError

# 10 crore NPR: far above any shoot, far below the database limit.
MAX_NPR = 100_000_000
# Bookings, projects and busy days can be planned up to two years ahead.
MAX_DAYS_AHEAD = 730
# Payments can be recorded up to three years back (older is a typo).
MAX_DAYS_BACK = 3 * 365

TOO_FAR = "Choose a date within the next two years."


def check_npr(value: int, field: str) -> int:
    """
    A whole NPR amount from 1 up to MAX_NPR.

    Raises:
        ValidationError: under 1 or over the cap, keyed by `field`.
    """
    if value < 1:
        raise ValidationError({field: "Enter an amount of at least NPR 1."})
    if value > MAX_NPR:
        raise ValidationError({field: f"Amounts can't be over NPR {MAX_NPR:,}."})
    return value


def latest_date() -> date:
    """The furthest future day anything can be planned for."""
    return timezone.localdate() + timedelta(days=MAX_DAYS_AHEAD)
