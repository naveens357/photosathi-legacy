"""
`python manage.py business_followups`: automatic client follow-ups (D-079).

Asks PhotoSathi clients for a review after a completed booking, and adds
follow-up tasks to owners for outside clients' reviews, anniversaries and
check-ins (see business/crm.py). Each happens once, so the command can run
as often as wanted; the `scheduler` service runs it with the hourly
booking reminders.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from business.crm import run_followups


class Command(BaseCommand):
    """Run every follow-up that is due."""

    help = "Send review requests and add follow-up tasks that are due."

    def handle(self, *args, **options) -> None:
        """Run once and say what was done."""
        counts = run_followups(timezone.localdate())
        self.stdout.write(
            "Follow-ups: {review_requests} review requests, {anniversaries} "
            "anniversaries, {checkins} check-ins.".format(**counts)
        )
