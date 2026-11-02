"""
Tests for bookings of several days and searching who is free on several
days (D-068).

Run inside Docker:
    docker compose exec backend python manage.py test bookings
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import CreatorProfile, Package
from creators.testing import make_listed

from .models import Booking, BusyDate


class MultiDateBookingTests(APITestCase):
    """A client books one creator for a three-day wedding."""

    def setUp(self):
        """A client, a creator with a day-rate package, and three days."""
        self.client_user = User.objects.create_user("sita@example.com")
        self.creator_user = User.objects.create_user("ram@example.com", role="creator")
        self.profile = CreatorProfile.objects.create(user=self.creator_user)
        self.package = Package.objects.create(
            creator=self.profile,
            title="Wedding day",
            price_npr=40000,
            rate_type=Package.RateType.DAY,
        )
        make_listed(self.profile)
        start = timezone.localdate() + timedelta(days=30)
        self.days = [start, start + timedelta(days=1), start + timedelta(days=2)]

    def request(self, user=None, days=None, **extra):
        """Request the creator for `days` (default: all three)."""
        self.client.force_authenticate(user or self.client_user)
        data = {
            "creator": self.profile.pk,
            "package": self.package.pk,
            "event_dates": [d.isoformat() for d in (days or self.days)],
            "event_district": "Kaski",
            "event_location": "Lakeside",
            **extra,
        }
        return self.client.post(reverse("booking-list"), data, format="json")

    def accept(self, booking_id):
        """The creator accepts a request."""
        self.client.force_authenticate(self.creator_user)
        return self.client.post(reverse("booking-accept", args=[booking_id]))

    def test_one_booking_covers_every_day(self):
        """The days are stored sorted; the first is event_date."""
        response = self.request(days=list(reversed(self.days)))
        self.assertEqual(response.status_code, 201, response.data)
        booking = Booking.objects.get()
        self.assertEqual(booking.event_dates, self.days)
        self.assertEqual(booking.event_date, self.days[0])

    def test_day_rate_is_charged_per_day(self):
        """A per-day package offers its price times the number of days."""
        self.request()
        self.assertEqual(Booking.objects.get().offered_price_npr, 120000)

    def test_a_busy_day_refuses_the_whole_request(self):
        """If any chosen day is busy, nothing is requested."""
        BusyDate.objects.create(creator=self.profile, date=self.days[1])
        response = self.request()
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Booking.objects.exists())

    def test_confirmed_days_block_calendar_and_other_requests(self):
        """
        Once confirmed, all three days show as taken and another request
        for the second day can't be accepted.
        """
        first = self.request().data["id"]
        other = User.objects.create_user("gita@example.com")
        second = self.request(user=other, days=[self.days[1]]).data["id"]
        self.assertEqual(self.accept(first).status_code, 200)

        calendar = self.client.get(
            reverse("creator-availability", args=[self.profile.pk]),
            {"from": self.days[0].isoformat(), "days": 5},
        ).data
        self.assertEqual(calendar["unavailable"][:3], self.days)
        self.assertEqual(self.accept(second).status_code, 400)

    def test_old_single_date_requests_still_work(self):
        """Apps that send only event_date get a one-day booking."""
        self.client.force_authenticate(self.client_user)
        response = self.client.post(
            reverse("booking-list"),
            {
                "creator": self.profile.pk,
                "package": self.package.pk,
                "event_date": self.days[0].isoformat(),
                "event_district": "Kaski",
                "event_location": "Lakeside",
            },
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Booking.objects.get().event_dates, [self.days[0]])

    def test_at_most_fourteen_days(self):
        """A request for 15 days is refused."""
        start = self.days[0]
        days = [start + timedelta(days=n) for n in range(15)]
        self.assertEqual(self.request(days=days).status_code, 400)

    def test_delivery_waits_for_the_last_day(self):
        """A multi-day job can't be delivered until after its last day."""
        booking = Booking.objects.create(
            client=self.client_user,
            creator=self.profile,
            event_date=timezone.localdate() - timedelta(days=1),
            event_dates=[
                timezone.localdate() - timedelta(days=1),
                timezone.localdate() + timedelta(days=1),
            ],
            event_district="Kaski",
            event_location="Lakeside",
            offered_price_npr=80000,
            status=Booking.Status.CONFIRMED,
        )
        self.client.force_authenticate(self.creator_user)
        detail = self.client.get(reverse("booking-detail", args=[booking.pk])).data
        self.assertNotIn("deliver", [a["action"] for a in detail["actions"]])


class FreeOnSeveralDaysTests(APITestCase):
    """`available_on` with several days lists creators free on all of them."""

    def setUp(self):
        """Two listed creators; one is busy on the second day."""
        self.day1 = timezone.localdate() + timedelta(days=20)
        self.day2 = self.day1 + timedelta(days=1)
        self.free, self.busy = [
            make_listed(
                CreatorProfile.objects.create(
                    user=User.objects.create_user(f"{name}@example.com", role="creator")
                )
            )
            for name in ("free", "busy")
        ]
        BusyDate.objects.create(creator=self.busy, date=self.day2)

    def ids(self, value):
        """Creator ids listed for `available_on=value`."""
        results = self.client.get(reverse("creator-list"), {"available_on": value}).data
        return {c["id"] for c in results["results"]}

    def test_free_on_all_days(self):
        """Busy on one of the days means left out."""
        both = f"{self.day1.isoformat()},{self.day2.isoformat()}"
        self.assertEqual(self.ids(both), {self.free.pk})
        self.assertEqual(self.ids(self.day1.isoformat()), {self.free.pk, self.busy.pk})

    def test_junk_dates_are_ignored(self):
        """Parts that aren't dates don't filter anything out."""
        self.assertEqual(self.ids("soon,later"), {self.free.pk, self.busy.pk})


class InsightsMultiDayTests(MultiDateBookingTests):
    """A confirmed multi-day job stays in "upcoming" until its last day."""

    # Only this test here; the inherited ones already ran above.
    test_one_booking_covers_every_day = None
    test_day_rate_is_charged_per_day = None
    test_a_busy_day_refuses_the_whole_request = None
    test_confirmed_days_block_calendar_and_other_requests = None
    test_old_single_date_requests_still_work = None
    test_at_most_fourteen_days = None
    test_delivery_waits_for_the_last_day = None

    def test_job_in_progress_is_still_upcoming(self):
        """Started yesterday, ends tomorrow: listed, with all its days."""
        today = timezone.localdate()
        days = [today - timedelta(days=1), today, today + timedelta(days=1)]
        Booking.objects.create(
            client=self.client_user,
            creator=self.profile,
            event_date=days[0],
            event_dates=days,
            event_district="Kaski",
            event_location="Lakeside",
            offered_price_npr=120000,
            agreed_price_npr=120000,
            status=Booking.Status.CONFIRMED,
        )
        self.client.force_authenticate(self.creator_user)
        insights = self.client.get(reverse("insights")).data
        upcoming = insights["provider"]["upcoming"]
        self.assertEqual(len(upcoming), 1)
        self.assertEqual(upcoming[0]["event_dates"], days)
