"""
`python manage.py send_reminders`: booking reminders as in-app
notifications (D-060, D-062).

- The day before a confirmed shoot, both sides are reminded.
- When a confirmed shoot is OVERDUE_DAYS in the past and the work still
  isn't delivered, the creator is nudged.

Each reminder is sent once (flags on the booking), so the command can run
as often as wanted: the `scheduler` service in docker-compose runs it
every hour. Running it twice in a row sends nothing the second time.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from bookings.models import Booking
from notifications import events

OVERDUE_DAYS = 14


def send_reminders() -> tuple[int, int]:
    """
    Send every reminder that is due and not yet sent.

    Returns:
        (shoot reminders, overdue nudges) sent this time.
    """
    today = timezone.localdate()
    confirmed = Booking.objects.filter(status=Booking.Status.CONFIRMED).select_related(
        "client", "creator__user"
    )
    shoots = confirmed.filter(
        event_date=today + timedelta(days=1), reminded_shoot=False
    )
    for booking in shoots:
        events.shoot_tomorrow(booking)
    shoot_count = shoots.update(reminded_shoot=True)

    # D-068: late counts from the last shoot day of a multi-day booking.
    cutoff = today - timedelta(days=OVERDUE_DAYS)
    late = [
        booking
        for booking in confirmed.filter(event_date__lte=cutoff, reminded_overdue=False)
        if booking.last_date <= cutoff
    ]
    for booking in late:
        events.delivery_overdue(booking, (today - booking.last_date).days)
    late_count = Booking.objects.filter(pk__in=[b.pk for b in late]).update(
        reminded_overdue=True
    )
    return shoot_count, late_count


class Command(BaseCommand):
    """Send due booking reminders."""

    help = "Send shoot-tomorrow and late-delivery reminders (D-062)."

    def handle(self, *args, **options) -> None:
        """Send them and say how many went out."""
        shoots, late = send_reminders()
        self.stdout.write(
            f"Sent {shoots} shoot reminders and {late} late-delivery nudges."
        )
