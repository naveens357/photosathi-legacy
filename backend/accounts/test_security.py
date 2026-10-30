"""
Security and input-limit tests (D-050, D-051): rate limits, refresh-token
revocation, and the bounds on money and dates.

Run inside Docker:
    docker compose run --rm backend python manage.py test accounts
"""

from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase
from rest_framework.throttling import ScopedRateThrottle

from accounts.authentication import REFRESH_COOKIE
from config.limits import MAX_NPR
from creators.models import CreatorProfile, Package
from creators.testing import make_listed

from .models import User

PASSWORD = "Strong-Test-Pass-2026"


class RateLimitTests(APITestCase):
    """Repeated sign-in attempts are slowed down (D-051)."""

    def setUp(self):
        """Start each test with an empty throttle history."""
        cache.clear()
        User.objects.create_user("ram@example.com", PASSWORD)

    def test_password_guessing_is_throttled(self):
        """After the limit, even the right password gets 429 for a while."""
        rates = {"auth": "3/min"}
        with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates):
            for _ in range(3):
                response = self.client.post(
                    reverse("token_obtain_pair"),
                    {"email": "ram@example.com", "password": "wrong"},
                )
                self.assertEqual(response.status_code, 401)
            response = self.client.post(
                reverse("token_obtain_pair"),
                {"email": "ram@example.com", "password": PASSWORD},
            )
            self.assertEqual(response.status_code, 429)


class TokenRevocationTests(APITestCase):
    """Logging out and refreshing revoke old refresh tokens (D-051)."""

    def setUp(self):
        """A user signed in through the app route."""
        cache.clear()
        User.objects.create_user("sita@example.com", PASSWORD)
        response = self.client.post(
            reverse("token_obtain_pair"),
            {"email": "sita@example.com", "password": PASSWORD},
        )
        self.refresh = response.data["refresh"]

    def test_refresh_rotates_and_old_token_stops_working(self):
        """Each refresh gives a new refresh token; the old one is refused."""
        url = reverse("token_refresh")
        first = self.client.post(url, {"refresh": self.refresh})
        self.assertEqual(first.status_code, 200)
        self.assertNotEqual(first.data["refresh"], self.refresh)
        again = self.client.post(url, {"refresh": self.refresh})
        self.assertEqual(again.status_code, 401)

    def test_logout_revokes_the_refresh_token(self):
        """An app's refresh token can't be used after logging out."""
        self.client.post(reverse("logout"), {"refresh": self.refresh})
        response = self.client.post(reverse("token_refresh"), {"refresh": self.refresh})
        self.assertEqual(response.status_code, 401)

    def test_logout_revokes_the_website_cookie(self):
        """The website's refresh cookie is revoked too."""
        browser = APIClient()
        browser.cookies[REFRESH_COOKIE] = self.refresh
        browser.post(reverse("logout"))
        response = self.client.post(reverse("token_refresh"), {"refresh": self.refresh})
        self.assertEqual(response.status_code, 401)


class InputLimitTests(APITestCase):
    """Money and date bounds give clear 400s, never server errors (D-050)."""

    def setUp(self):
        """A client and a bookable creator."""
        cache.clear()
        self.hirer = User.objects.create_user("sita@example.com")
        creator = User.objects.create_user(
            "ram@example.com", role=User.Role.CREATOR, first_name="Ram"
        )
        self.profile = make_listed(CreatorProfile.objects.create(user=creator))
        self.creator = creator
        self.client.force_authenticate(self.hirer)
        self.day = timezone.localdate() + timedelta(days=10)

    def book(self, **extra):
        """Send a booking request with some fields overridden."""
        data = {
            "creator": self.profile.pk,
            "event_date": self.day.isoformat(),
            "event_district": "Kathmandu",
            "event_location": "Thamel",
            "offered_price_npr": 5000,
            **extra,
        }
        return self.client.post(reverse("booking-list"), data)

    def test_huge_and_zero_amounts_are_refused(self):
        """Offers, counters, packages and budgets stay within NPR 1 to the cap."""
        for value in (0, -1, MAX_NPR + 1, 10**12):
            self.assertEqual(self.book(offered_price_npr=value).status_code, 400)
        booking_id = self.book().data["id"]
        self.client.force_authenticate(self.creator)
        counter = reverse("booking-counter", args=[booking_id])
        for value in (0, MAX_NPR + 1, 10**12):
            response = self.client.post(counter, {"counter_price_npr": value})
            self.assertEqual(response.status_code, 400, value)
        packages = reverse("my-package-list")
        response = self.client.post(
            packages, {"title": "Big", "price_npr": MAX_NPR + 1, "rate_type": "day"}
        )
        self.assertEqual(response.status_code, 400)
        self.client.force_authenticate(self.hirer)
        for value in (0, MAX_NPR + 1):
            response = self.client.post(
                reverse("project-list"), {"title": "P", "budget_npr": value}
            )
            self.assertEqual(response.status_code, 400, value)

    def test_dates_far_ahead_or_long_ago_are_refused(self):
        """Year-9999 bookings, projects and busy days; payments from 1900."""
        self.assertEqual(self.book(event_date="9999-12-31").status_code, 400)
        response = self.client.post(
            reverse("project-list"), {"title": "P", "shoot_date": "9999-01-01"}
        )
        self.assertEqual(response.status_code, 400)
        self.client.force_authenticate(self.creator)
        response = self.client.post(
            reverse("my-busy-date-list"), {"date": "9999-01-01"}
        )
        self.assertEqual(response.status_code, 400)

        self.client.force_authenticate(self.hirer)
        booking_id = self.book().data["id"]
        self.client.force_authenticate(self.creator)
        self.client.post(reverse("booking-accept", args=[booking_id]))
        response = self.client.post(
            reverse("booking-deliverables", args=[booking_id]),
            {"title": "Album", "due_date": "9999-01-01"},
        )
        self.assertEqual(response.status_code, 400)
        self.client.force_authenticate(self.hirer)
        response = self.client.post(
            reverse("booking-payments", args=[booking_id]),
            {"amount_npr": 100, "method": "cash", "paid_on": "1900-01-01"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("paid_on", response.data)

    def test_search_text_is_capped_and_safe(self):
        """Very long or SQL-looking searches are handled normally."""
        for q in ("x" * 10000, "' OR 1=1; DROP TABLE creators;--"):
            response = self.client.get(reverse("creator-list"), {"q": q})
            self.assertEqual(response.status_code, 200)
        self.assertTrue(Package.objects.exists())  # Nothing was dropped.
