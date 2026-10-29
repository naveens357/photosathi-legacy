"""
Tests for reviews: only after a completed booking, with a reason (D-009).

Run inside Docker:
    docker compose run --rm backend python manage.py test
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from bookings.models import Booking
from creators.models import CreatorProfile
from creators.testing import make_listed

GOOD_COMMENT = "Arrived early, captured every ritual and delivered in a week."


class ReviewTests(APITestCase):
    """POST /bookings/<id>/review/ and GET /creators/<id>/reviews/."""

    def setUp(self):
        """A client and creator with one booking in a chosen status."""
        self.client_user = User.objects.create_user(
            "sita@example.com", first_name="Sita", last_name="Karki"
        )
        creator_user = User.objects.create_user("ram@example.com", role="creator")
        self.profile = make_listed(CreatorProfile.objects.create(user=creator_user))
        self.booking = Booking.objects.create(
            client=self.client_user,
            creator=self.profile,
            event_date=timezone.localdate() - timedelta(days=10),
            event_district="Kathmandu",
            event_location="Boudha",
            offered_price_npr=40000,
            status=Booking.Status.COMPLETED,
        )
        self.url = reverse("booking-review", args=[self.booking.pk])

    def post_review(self, user=None, **data):
        """Send a review as `user` (default: the booking's client)."""
        self.client.force_authenticate(user or self.client_user)
        body = {"rating": 5, "comment": GOOD_COMMENT}
        body.update(data)
        return self.client.post(self.url, body)

    def test_client_reviews_completed_booking(self):
        """The review is saved and shows on the public profile list."""
        response = self.post_review()
        self.assertEqual(response.status_code, 201, response.data)
        public = self.client.get(reverse("creator-reviews", args=[self.profile.pk]))
        self.assertEqual(public.data["count"], 1)
        self.assertEqual(public.data["results"][0]["client_name"], "Sita K.")
        detail = self.client.get(reverse("creator-list"))
        self.assertEqual(detail.data["results"][0]["average_rating"], 5.0)

    def test_comment_must_be_30_characters(self):
        """D-009: a short 'nice' isn't enough."""
        response = self.post_review(comment="Nice!")
        self.assertEqual(response.status_code, 400)

    def test_rating_must_be_1_to_5(self):
        """Out-of-range stars are refused."""
        self.assertEqual(self.post_review(rating=6).status_code, 400)
        self.assertEqual(self.post_review(rating=0).status_code, 400)

    def test_only_after_completion(self):
        """D-009: no review until the client confirmed delivery."""
        Booking.objects.filter(pk=self.booking.pk).update(
            status=Booking.Status.DELIVERED
        )
        self.assertEqual(self.post_review().status_code, 400)

    def test_only_one_review_per_booking(self):
        """A second review for the same booking is refused."""
        self.post_review()
        self.assertEqual(self.post_review().status_code, 400)

    def test_only_the_bookings_client(self):
        """SECURITY: the creator or a stranger can't write the review."""
        stranger = User.objects.create_user("x@example.com")
        self.assertEqual(self.post_review(user=stranger).status_code, 403)
        self.assertEqual(self.post_review(user=self.profile.user).status_code, 403)
