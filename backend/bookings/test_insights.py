"""
Tests for the insights dashboard and payment ledger export (D-027).

Run inside Docker:
    docker compose exec backend python manage.py test
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import Category, CreatorProfile, Package

from .models import Booking, Payment

TODAY = timezone.localdate()


def make_creator(email: str, kind: str = "individual") -> CreatorProfile:
    """A creator account with a profile."""
    user = User.objects.create_user(email, role=User.Role.CREATOR)
    return CreatorProfile.objects.create(user=user, kind=kind)


class InsightsTests(APITestCase):
    """GET /api/v1/insights/."""

    def setUp(self):
        """A studio with one paid-in-part job, crew, a declined request."""
        self.client_user = User.objects.create_user("sita@example.com")
        self.studio = make_creator("studio@example.com", kind="studio")
        self.freelancer = make_creator("free@example.com")
        self.job = Booking.objects.create(
            client=self.client_user,
            creator=self.studio,
            event_date=TODAY - timedelta(days=5),
            event_district="Kathmandu",
            event_location="Venue",
            offered_price_npr=100000,
            agreed_price_npr=100000,
            status=Booking.Status.DELIVERED,
        )
        Booking.objects.create(
            client=self.client_user,
            creator=self.studio,
            event_date=TODAY + timedelta(days=5),
            event_district="Kathmandu",
            event_location="Venue",
            offered_price_npr=1000,
            status=Booking.Status.DECLINED,
        )
        Payment.objects.create(
            booking=self.job,
            amount_npr=40000,
            method="cash",
            paid_on=TODAY,
            recorded_by=self.client_user,
        )
        crew = Booking.objects.create(
            client=self.studio.user,
            creator=self.freelancer,
            for_booking=self.job,
            event_date=self.job.event_date,
            event_district="Kathmandu",
            event_location="Venue",
            offered_price_npr=20000,
            agreed_price_npr=20000,
            status=Booking.Status.CONFIRMED,
        )
        Payment.objects.create(
            booking=crew,
            amount_npr=5000,
            method="khalti",
            paid_on=TODAY,
            recorded_by=self.studio.user,
        )

    def insights(self, user) -> dict:
        """Insights JSON for `user`."""
        self.client.force_authenticate(user)
        response = self.client.get(reverse("insights"))
        self.assertEqual(response.status_code, 200)
        return response.data

    def test_studio_figures(self):
        """Booked, received, overdue balance, acceptance and job margin."""
        data = self.insights(self.studio.user)
        provider = data["provider"]
        self.assertEqual(provider["booked_total"], 100000)
        self.assertEqual(provider["received_total"], 40000)
        self.assertEqual(provider["outstanding_total"], 60000)
        self.assertEqual(provider["acceptance_rate"], 50)  # 1 won of 2 decided
        self.assertTrue(provider["receivables"][0]["overdue"])  # delivered, unpaid
        self.assertEqual(provider["jobs"][0]["margin"], 80000)
        self.assertEqual(provider["jobs"][0]["margin_percent"], 80)
        # The studio's own spending on crew is on the hirer side.
        self.assertEqual(data["hirer"]["owed_total"], 15000)
        self.assertTrue(data["hirer"]["payables"][0]["is_crew"])
        # The client's 40,000 record waits for the studio to confirm.
        self.assertEqual(data["awaiting_confirmation"], 1)

    def test_client_gets_hirer_figures_only(self):
        """Clients have no provider section."""
        data = self.insights(self.client_user)
        self.assertIsNone(data["provider"])
        self.assertEqual(data["hirer"]["paid_total"], 40000)

    def test_price_benchmark_needs_three_others(self):
        """The median appears only with at least 3 comparable packages."""
        wedding = Category.objects.get(slug="wedding")
        Package.objects.create(
            creator=self.studio, title="Mine", category=wedding, price_npr=90000
        )
        for index, price in enumerate([50000, 70000]):
            other = make_creator(f"o{index}@example.com")
            Package.objects.create(
                creator=other, title="X", category=wedding, price_npr=price
            )
        self.assertEqual(self.insights(self.studio.user)["benchmarks"], [])
        third = make_creator("o3@example.com")
        Package.objects.create(
            creator=third, title="X", category=wedding, price_npr=60000
        )
        benchmark = self.insights(self.studio.user)["benchmarks"][0]
        self.assertEqual(benchmark["median_price"], 60000)
        self.assertEqual(benchmark["sample_size"], 3)

    def test_ledger_csv_has_both_directions(self):
        """The CSV export lists money in and money out."""
        self.client.force_authenticate(self.studio.user)
        response = self.client.get(reverse("insights"), {"export": "csv"})
        self.assertEqual(response["Content-Type"], "text/csv")
        lines = response.content.decode().strip().splitlines()
        self.assertEqual(len(lines), 3)  # header + 1 in + 1 out
        self.assertIn(",in,40000,", lines[1] + lines[2])
        self.assertIn(",out,5000,", lines[1] + lines[2])

    def test_requires_login(self):
        """Anonymous visitors get 401."""
        self.assertEqual(self.client.get(reverse("insights")).status_code, 401)
