"""
Tests for creator availability and double-booking rules (D-037).

Run inside Docker:
    docker compose run --rm backend python manage.py test bookings
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import CreatorProfile, Package
from creators.testing import make_listed

from .models import Booking, BusyDate


class AvailabilityTests(APITestCase):
    """Busy days, the public calendar and the one-job-per-day rule."""

    def setUp(self):
        """Two clients and one creator with a package."""
        self.sita = User.objects.create_user("sita@example.com")
        self.bikash = User.objects.create_user("bikash@example.com")
        self.creator_user = User.objects.create_user(
            "ram@example.com", role=User.Role.CREATOR
        )
        self.profile = CreatorProfile.objects.create(user=self.creator_user)
        self.package = Package.objects.create(
            creator=self.profile, title="Wedding day", price_npr=80000
        )
        make_listed(self.profile)
        self.day = timezone.localdate() + timedelta(days=30)

    def request(self, user, day=None):
        """`user` asks for the creator on `day` (default: self.day)."""
        self.client.force_authenticate(user)
        return self.client.post(
            reverse("booking-list"),
            {
                "creator": self.profile.pk,
                "package": self.package.pk,
                "event_date": (day or self.day).isoformat(),
                "event_district": "Lalitpur",
                "event_location": "Patan",
            },
        )

    def accept(self, booking_id):
        """The creator accepts a request."""
        self.client.force_authenticate(self.creator_user)
        return self.client.post(reverse("booking-accept", args=[booking_id]))

    def test_creator_marks_and_frees_a_busy_day(self):
        """POST adds a day, a repeat is refused, DELETE frees it."""
        self.client.force_authenticate(self.creator_user)
        url = reverse("my-busy-date-list")
        response = self.client.post(url, {"date": self.day.isoformat(), "note": "Trek"})
        self.assertEqual(response.status_code, 201)
        again = self.client.post(url, {"date": self.day.isoformat()})
        self.assertEqual(again.status_code, 400)
        self.assertEqual(len(self.client.get(url).data), 1)
        delete = self.client.delete(
            reverse("my-busy-date-detail", args=[response.data["id"]])
        )
        self.assertEqual(delete.status_code, 204)
        self.assertFalse(BusyDate.objects.exists())

    def test_past_days_and_clients_are_refused(self):
        """Only creators mark days, and only today or later."""
        self.client.force_authenticate(self.creator_user)
        yesterday = timezone.localdate() - timedelta(days=1)
        response = self.client.post(
            reverse("my-busy-date-list"), {"date": yesterday.isoformat()}
        )
        self.assertEqual(response.status_code, 400)
        self.client.force_authenticate(self.sita)
        response = self.client.post(
            reverse("my-busy-date-list"), {"date": self.day.isoformat()}
        )
        self.assertEqual(response.status_code, 403)

    def test_creator_cannot_delete_another_creators_day(self):
        """SECURITY: busy days are looked up within the creator's own only."""
        other_user = User.objects.create_user("x@example.com", role=User.Role.CREATOR)
        other = CreatorProfile.objects.create(user=other_user)
        mark = BusyDate.objects.create(creator=other, date=self.day)
        self.client.force_authenticate(self.creator_user)
        response = self.client.delete(reverse("my-busy-date-detail", args=[mark.pk]))
        self.assertEqual(response.status_code, 404)
        self.assertTrue(BusyDate.objects.filter(pk=mark.pk).exists())

    def test_request_on_a_busy_day_is_refused(self):
        """A client can't request a day the creator marked busy."""
        BusyDate.objects.create(creator=self.profile, date=self.day)
        response = self.request(self.sita)
        self.assertEqual(response.status_code, 400)
        self.assertIn("event_date", response.data)

    def test_no_two_confirmed_jobs_on_one_day(self):
        """A second request that day is refused once the first is confirmed."""
        first = self.request(self.sita).data["id"]
        second = self.request(self.bikash).data["id"]  # Both still requests.
        self.assertEqual(self.accept(first).status_code, 200)
        # Confirming the other one now would double-book the creator.
        response = self.accept(second)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Booking.objects.get(pk=second).status, "requested")
        # And new requests for that day are refused.
        self.assertEqual(self.request(self.bikash).status_code, 400)
        # Another day is fine.
        other_day = self.day + timedelta(days=1)
        self.assertEqual(self.request(self.bikash, other_day).status_code, 201)

    def test_public_calendar_hides_reasons(self):
        """Busy marks and confirmed bookings show as plain unavailable days."""
        busy = self.day + timedelta(days=2)
        BusyDate.objects.create(creator=self.profile, date=busy, note="Private")
        booking = self.request(self.sita).data["id"]
        self.accept(booking)
        self.client.force_authenticate(None)
        response = self.client.get(
            reverse("creator-availability", args=[self.profile.pk])
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["unavailable"], [self.day, busy])
        self.assertNotIn("Private", str(response.data))

    def test_calendar_window_is_capped(self):
        """At most 120 days; a bad start date falls back to today."""
        response = self.client.get(
            reverse("creator-availability", args=[self.profile.pk]),
            {"from": "not-a-date", "days": 1000},
        )
        self.assertEqual(response.data["from"], timezone.localdate())
        self.assertEqual((response.data["to"] - response.data["from"]).days, 119)

    def test_accept_locks_the_creator_calendar(self):
        """
        D-076: accepting also locks the creator's row (through the join),
        so two accepts for one creator take turns instead of both passing
        the calendar check. Dropping select_related("creator") would undo it.
        """
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        booking_id = self.request(self.sita).data["id"]
        with CaptureQueriesContext(connection) as queries:
            self.assertEqual(self.accept(booking_id).status_code, 200)
        self.assertTrue(
            any(
                "FOR UPDATE" in q["sql"] and "creators_creatorprofile" in q["sql"]
                for q in queries.captured_queries
            )
        )
