"""
Tests for D-062: review replies and part ratings, cancellation policies,
booking reports and booking reminders.

Run inside Docker:
    docker compose exec backend python manage.py test reviews
"""

from datetime import timedelta
from io import StringIO

from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from bookings.models import Booking
from creators.models import CreatorProfile, Package
from creators.testing import make_listed
from moderation.models import Report
from notifications.models import Notification

from .models import Review

COMMENT = "Lovely photos and very kind to our families all day long."


class Fixture(APITestCase):
    """A client, a creator with a strict package, and a completed booking."""

    def setUp(self):
        """People, package and booking used by every test."""
        self.client_user = User.objects.create_user(
            "sita@example.com", first_name="Sita"
        )
        creator_user = User.objects.create_user("ram@example.com", role="creator")
        self.creator_user = creator_user
        self.profile = make_listed(CreatorProfile.objects.create(user=creator_user))
        self.package = Package.objects.create(
            creator=self.profile,
            title="Wedding day",
            price_npr=80000,
            cancellation_policy=Package.Cancellation.STRICT,
        )
        self.booking = self.book(Booking.Status.COMPLETED, days=-10)

    def book(self, status, days):
        """A booking `days` from today in `status`."""
        return Booking.objects.create(
            client=self.client_user,
            creator=self.profile,
            package=self.package,
            event_date=timezone.localdate() + timedelta(days=days),
            event_district="Kaski",
            event_location="Lakeside",
            offered_price_npr=80000,
            status=status,
        )


class ReviewReplyTests(Fixture):
    """Part ratings and the creator's public reply."""

    def review(self):
        """The client reviews the completed booking with part ratings."""
        self.client.force_authenticate(self.client_user)
        return self.client.post(
            reverse("booking-review", args=[self.booking.pk]),
            {"rating": 5, "comment": COMMENT, "quality": 5, "punctuality": 3},
        )

    def test_part_ratings_are_saved_and_averaged(self):
        """Profile shows averages; parts nobody rated stay null."""
        self.assertEqual(self.review().status_code, 201)
        detail = self.client.get(reverse("creator-detail", args=[self.profile.pk]))
        self.assertEqual(
            detail.data["rating_breakdown"],
            {"quality": 5.0, "communication": None, "punctuality": 3.0},
        )

    def test_creator_replies_and_client_is_told(self):
        """The reviewed creator answers; the client gets a notification."""
        review_id = self.review().data["id"]
        self.client.force_authenticate(self.creator_user)
        response = self.client.post(
            reverse("review-reply", args=[review_id]), {"reply": "Thank you, Sita!"}
        )
        self.assertEqual(response.data["reply"], "Thank you, Sita!")
        self.assertTrue(
            Notification.objects.filter(
                user=self.client_user, text__contains="replied to your review"
            ).exists()
        )

    def test_only_the_reviewed_creator_can_reply(self):
        """SECURITY: the client (or anyone else) can't write the reply."""
        review_id = self.review().data["id"]
        self.client.force_authenticate(self.client_user)
        response = self.client.post(
            reverse("review-reply", args=[review_id]), {"reply": "Fake answer"}
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(Review.objects.get().reply, "")


class CancellationAndReportTests(Fixture):
    """Cancellation text on bookings; reporting a booking problem."""

    def test_booking_shows_its_package_policy(self):
        """The strict package's words travel with the booking."""
        self.client.force_authenticate(self.client_user)
        detail = self.client.get(reverse("booking-detail", args=[self.booking.pk]))
        self.assertIn(
            "kept once the booking is confirmed", detail.data["cancellation_text"]
        )

    def test_party_reports_a_booking(self):
        """The client can report a no-show on their own booking."""
        self.client.force_authenticate(self.client_user)
        response = self.client.post(
            reverse("report-create"),
            {"booking": self.booking.pk, "reason": "no_show", "details": "Never came."},
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Report.objects.get().booking, self.booking)

    def test_strangers_cannot_report_a_booking(self):
        """SECURITY: only the booking's two sides may report it."""
        stranger = User.objects.create_user("x@example.com")
        self.client.force_authenticate(stranger)
        response = self.client.post(
            reverse("report-create"), {"booking": self.booking.pk, "reason": "scam"}
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Report.objects.exists())


class ReminderTests(Fixture):
    """The hourly reminder job."""

    def run_job(self):
        """Run send_reminders quietly."""
        call_command("send_reminders", stdout=StringIO())

    def test_shoot_tomorrow_reminds_both_sides_once(self):
        """Both people hear about tomorrow's shoot, and only once."""
        booking = self.book(Booking.Status.CONFIRMED, days=1)
        self.run_job()
        self.run_job()
        reminders = Notification.objects.filter(
            target_id=booking.pk, text__startswith="Reminder"
        )
        self.assertEqual(
            sorted(reminders.values_list("user__email", flat=True)),
            ["ram@example.com", "sita@example.com"],
        )

    def test_late_delivery_nudges_the_creator(self):
        """Confirmed but undelivered 14+ days after the shoot: nudge once."""
        booking = self.book(Booking.Status.CONFIRMED, days=-20)
        self.run_job()
        self.run_job()
        nudges = Notification.objects.filter(
            target_id=booking.pk, text__startswith="Delivery for"
        )
        self.assertEqual(nudges.count(), 1)
        self.assertEqual(nudges.get().user, self.creator_user)
