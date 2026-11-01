"""
Tests for searching creators free on a date (D-061).

Run inside Docker:
    docker compose exec backend python manage.py test creators
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from bookings.models import Booking, BusyDate

from .models import CreatorProfile
from .testing import make_listed


class AvailableOnSearchTests(APITestCase):
    """`?available_on=` hides creators who are busy or booked that day."""

    def setUp(self):
        """Three listed creators and a client; the shoot day is next month."""
        self.day = timezone.localdate() + timedelta(days=30)
        self.creators = {}
        for name in ("free", "busy", "booked"):
            user = User.objects.create_user(f"{name}@example.com", role="creator")
            self.creators[name] = make_listed(CreatorProfile.objects.create(user=user))
        BusyDate.objects.create(creator=self.creators["busy"], date=self.day)
        client = User.objects.create_user("bina@example.com")
        Booking.objects.create(
            client=client,
            creator=self.creators["booked"],
            event_date=self.day,
            event_district="Kaski",
            offered_price_npr=50000,
            status=Booking.Status.CONFIRMED,
        )
        # A request that isn't confirmed yet doesn't block the day.
        Booking.objects.create(
            client=client,
            creator=self.creators["free"],
            event_date=self.day,
            event_district="Kaski",
            offered_price_npr=50000,
        )

    def ids(self, **params):
        """Profile ids in the search results."""
        results = self.client.get(reverse("creator-list"), params).data["results"]
        return {creator["id"] for creator in results}

    def test_only_free_creators_are_listed(self):
        """Busy and confirmed-booked creators drop out for that day."""
        self.assertEqual(
            self.ids(available_on=self.day.isoformat()), {self.creators["free"].pk}
        )

    def test_other_days_and_bad_input_change_nothing(self):
        """Another day, or a date that isn't one, lists everybody."""
        everyone = {profile.pk for profile in self.creators.values()}
        other_day = (self.day + timedelta(days=1)).isoformat()
        self.assertEqual(self.ids(available_on=other_day), everyone)
        self.assertEqual(self.ids(available_on="next friday"), everyone)
