"""
Tests for quote requests (D-063): one brief to several creators, answers
with a price, and choosing one.

Run inside Docker:
    docker compose exec backend python manage.py test bookings
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import CreatorProfile
from creators.testing import make_listed
from notifications.models import Notification

from .models import Booking, BusyDate, QuoteRequest


class QuoteTests(APITestCase):
    """A client asks three creators for a price."""

    def setUp(self):
        """A client and three listed creators."""
        self.client_user = User.objects.create_user("sita@example.com")
        self.creators = []
        for name in ("asha", "bikash", "chandra"):
            user = User.objects.create_user(f"{name}@example.com", role="creator")
            self.creators.append(make_listed(CreatorProfile.objects.create(user=user)))
        self.day = timezone.localdate() + timedelta(days=40)

    def ask(self, creators=None):
        """The client sends the brief; returns the response."""
        self.client.force_authenticate(self.client_user)
        return self.client.post(
            reverse("quote-list"),
            {
                "creators": [c.pk for c in (creators or self.creators)],
                "event_date": self.day.isoformat(),
                "event_district": "Kaski",
                "event_location": "Lakeside, Pokhara",
                "details": "Small wedding, about 80 guests.",
                "budget_npr": 60000,
            },
            format="json",
        )

    def act(self, user, booking_id, action, **data):
        """`user` presses a booking button."""
        self.client.force_authenticate(user)
        return self.client.post(
            reverse(f"booking-{action.replace('_', '-')}", args=[booking_id]), data
        )

    def test_one_request_per_creator(self):
        """Each creator gets a request with the budget as the offer."""
        response = self.ask()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Booking.objects.filter(quote__isnull=False).count(), 3)
        self.assertEqual(
            set(Booking.objects.values_list("offered_price_npr", flat=True)), {60000}
        )
        self.assertEqual(len(response.data["answers"]), 3)

    def test_creators_answer_with_a_price_not_accept(self):
        """Accepting the budget isn't offered; a price (counter) is."""
        booking = Booking.objects.get(pk=self.ask().data["answers"][0]["booking"])
        creator = booking.creator.user
        self.client.force_authenticate(creator)
        detail = self.client.get(reverse("booking-detail", args=[booking.pk])).data
        self.assertNotIn("accept", [a["action"] for a in detail["actions"]])
        self.assertTrue(detail["is_quote"])
        self.assertEqual(self.act(creator, booking.pk, "accept").status_code, 400)

    def test_choosing_one_cancels_the_others(self):
        """Accepting one price cancels the other open answers and says so."""
        answers = self.ask().data["answers"]
        first, second = answers[0]["booking"], answers[1]["booking"]
        for booking_id, price in ((first, 55000), (second, 65000)):
            creator = Booking.objects.get(pk=booking_id).creator.user
            self.act(creator, booking_id, "counter", counter_price_npr=price)
        self.act(self.client_user, first, "accept_counter")

        statuses = dict(Booking.objects.values_list("pk", "status"))
        self.assertEqual(statuses[first], "confirmed")
        self.assertEqual({statuses[a["booking"]] for a in answers[1:]}, {"cancelled"})
        self.assertEqual(
            Notification.objects.filter(text__contains="chose another creator").count(),
            2,
        )

    def test_all_or_nothing_when_one_creator_is_busy(self):
        """A busy creator stops the whole send, naming that creator."""
        busy = self.creators[1]
        BusyDate.objects.create(creator=busy, date=self.day)
        response = self.ask()
        self.assertEqual(response.status_code, 400)
        self.assertIn(str(busy.pk), response.data["creators"])
        self.assertFalse(QuoteRequest.objects.exists())
        self.assertFalse(Booking.objects.exists())

    def test_two_to_three_different_creators(self):
        """One creator alone, or the same one twice, is refused."""
        self.assertEqual(self.ask(self.creators[:1]).status_code, 400)
        self.assertEqual(self.ask([self.creators[0]] * 2).status_code, 400)

    def test_quotes_are_private(self):
        """SECURITY: another client can't read someone's quote."""
        quote_id = self.ask().data["id"]
        other = User.objects.create_user("x@example.com")
        self.client.force_authenticate(other)
        response = self.client.get(reverse("quote-detail", args=[quote_id]))
        self.assertEqual(response.status_code, 404)
