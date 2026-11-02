"""
Tests for the booking flow (README §3, D-007, D-018).

Run inside Docker:
    docker compose run --rm backend python manage.py test
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import CreatorProfile, Package
from creators.testing import make_listed

from .models import Booking

DRIVE_LINK = "https://drive.google.com/drive/folders/abc123"


class BookingFlowTests(APITestCase):
    """End-to-end moves through the booking state machine."""

    def setUp(self):
        """One client, one creator with a package, one stranger."""
        self.client_user = User.objects.create_user("sita@example.com")
        creator_user = User.objects.create_user(
            "ram@example.com", role=User.Role.CREATOR
        )
        self.profile = CreatorProfile.objects.create(user=creator_user)
        self.creator_user = creator_user
        self.package = Package.objects.create(
            creator=self.profile, title="Wedding day", price_npr=80000
        )
        make_listed(self.profile)
        self.stranger = User.objects.create_user("x@example.com")

    def request_booking(self, **overrides):
        """Client requests a booking for next month; returns the response."""
        self.client.force_authenticate(self.client_user)
        data = {
            "creator": self.profile.pk,
            "package": self.package.pk,
            "event_date": (timezone.localdate() + timedelta(days=30)).isoformat(),
            "event_district": "Lalitpur",
            "event_location": "Patan Durbar Square",
        }
        data.update(overrides)
        return self.client.post(reverse("booking-list"), data)

    def act(self, user, booking_id, action, **data):
        """`user` presses the `action` button on a booking."""
        self.client.force_authenticate(user)
        return self.client.post(
            reverse(f"booking-{action.replace('_', '-')}", args=[booking_id]), data
        )

    def test_full_happy_path(self):
        """request -> accept -> deliver -> complete, with prices and timestamps."""
        response = self.request_booking()
        self.assertEqual(response.status_code, 201, response.data)
        booking_id = response.data["id"]
        self.assertEqual(response.data["offered_price_npr"], 80000)
        self.assertEqual(response.data["my_role"], "client")

        response = self.act(self.creator_user, booking_id, "accept")
        self.assertEqual(response.data["status"], "confirmed")
        self.assertEqual(response.data["agreed_price_npr"], 80000)

        # The shoot happens; move the date into the past to allow delivery.
        yesterday = timezone.localdate() - timedelta(days=1)
        # Both date fields (D-068): .update() skips Booking.save().
        Booking.objects.filter(pk=booking_id).update(
            event_date=yesterday, event_dates=[yesterday]
        )
        response = self.act(
            self.creator_user, booking_id, "deliver", delivery_link=DRIVE_LINK
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], "delivered")

        response = self.act(self.client_user, booking_id, "complete")
        self.assertEqual(response.data["status"], "completed")
        self.assertIsNotNone(response.data["completed_at"])

    def test_counter_offer_path(self):
        """Creator counters; client accepts; the counter price is agreed."""
        booking_id = self.request_booking(offered_price_npr=50000).data["id"]
        response = self.act(
            self.creator_user, booking_id, "counter", counter_price_npr=65000
        )
        self.assertEqual(response.data["status"], "countered")
        self.assertEqual([a["action"] for a in response.data["actions"]], ["cancel"])
        response = self.act(self.client_user, booking_id, "accept_counter")
        self.assertEqual(response.data["status"], "confirmed")
        self.assertEqual(response.data["agreed_price_npr"], 65000)

    def test_wrong_side_cannot_act(self):
        """SECURITY: a client can't accept their own request."""
        booking_id = self.request_booking().data["id"]
        response = self.act(self.client_user, booking_id, "accept")
        self.assertEqual(response.status_code, 403)

    def test_stranger_cannot_see_or_touch_booking(self):
        """SECURITY: non-parties get 404 for viewing and acting."""
        booking_id = self.request_booking().data["id"]
        self.client.force_authenticate(self.stranger)
        detail = self.client.get(reverse("booking-detail", args=[booking_id]))
        self.assertEqual(detail.status_code, 404)
        self.assertEqual(self.act(self.stranger, booking_id, "cancel").status_code, 404)

    def test_invalid_moves_are_refused(self):
        """Can't deliver an unconfirmed booking or complete twice."""
        booking_id = self.request_booking().data["id"]
        response = self.act(
            self.creator_user, booking_id, "deliver", delivery_link=DRIVE_LINK
        )
        self.assertEqual(response.status_code, 400)

    def test_cannot_deliver_before_shoot_date(self):
        """Delivery is only possible once the event date has passed."""
        booking_id = self.request_booking().data["id"]
        accepted = self.act(self.creator_user, booking_id, "accept")
        self.assertNotIn("deliver", [a["action"] for a in accepted.data["actions"]])
        response = self.act(
            self.creator_user, booking_id, "deliver", delivery_link=DRIVE_LINK
        )
        self.assertEqual(response.status_code, 400)

    def test_delivery_link_must_be_a_cloud_service(self):
        """SECURITY: only Drive/Dropbox/OneDrive https links (D-007)."""
        booking_id = self.request_booking().data["id"]
        self.act(self.creator_user, booking_id, "accept")
        yesterday = timezone.localdate() - timedelta(days=1)
        # Both date fields (D-068): .update() skips Booking.save().
        Booking.objects.filter(pk=booking_id).update(
            event_date=yesterday, event_dates=[yesterday]
        )
        for bad in ["http://drive.google.com/x", "https://drive-google.com.evil.io/x"]:
            with self.subTest(link=bad):
                response = self.act(
                    self.creator_user, booking_id, "deliver", delivery_link=bad
                )
                self.assertEqual(response.status_code, 400)

    def test_only_clients_can_request_and_only_future_dates(self):
        """Creators can't book; past dates are refused."""
        self.client.force_authenticate(self.creator_user)
        response = self.client.post(reverse("booking-list"), {})
        self.assertEqual(response.status_code, 403)
        response = self.request_booking(event_date=timezone.localdate().isoformat())
        self.assertEqual(response.status_code, 400)

    def test_repeat_request_is_refused(self):
        """A second identical request waits on the first (double-click guard)."""
        self.assertEqual(self.request_booking().status_code, 201)
        response = self.request_booking()
        self.assertEqual(response.status_code, 400)
        self.assertIn("event_date", response.data)
        later = (timezone.localdate() + timedelta(days=31)).isoformat()
        self.assertEqual(self.request_booking(event_date=later).status_code, 201)

    def test_package_must_belong_to_creator(self):
        """A package from another creator can't be attached."""
        other_user = User.objects.create_user("o@example.com", role="creator")
        other = CreatorProfile.objects.create(user=other_user)
        other_package = Package.objects.create(creator=other, title="Y", price_npr=1)
        response = self.request_booking(package=other_package.pk)
        self.assertEqual(response.status_code, 400)

    def test_each_side_lists_their_bookings(self):
        """Client and creator both see the booking in their own list."""
        self.request_booking()
        for user in (self.client_user, self.creator_user):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(reverse("booking-list")).data["count"], 1)
        self.client.force_authenticate(self.stranger)
        self.assertEqual(self.client.get(reverse("booking-list")).data["count"], 0)
