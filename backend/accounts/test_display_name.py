"""
Tests for User.display_name: one naming rule everywhere.

Run inside Docker:
    docker compose exec backend python manage.py test accounts
"""

from django.test import TestCase

from creators.models import CreatorProfile

from .models import User


class DisplayNameTests(TestCase):
    """Studios, business clients, people and accounts with no name."""

    def test_studio_uses_its_business_name(self):
        """A studio is named by its business (D-025)."""
        user = User.objects.create_user(
            "lens@example.com", role="creator", first_name="Ram"
        )
        CreatorProfile.objects.create(
            user=user, kind="studio", business_name="Lens Studio"
        )
        self.assertEqual(user.display_name, "Lens Studio")

    def test_business_client_uses_the_business(self):
        """A client hiring for a café is the café (D-070), in every app."""
        user = User.objects.create_user(
            "cafe@example.com", first_name="Sita", business_name="Himalayan Java"
        )
        self.assertEqual(user.display_name, "Himalayan Java")

    def test_person_and_fallback(self):
        """Full name, else the part of the email before the @."""
        named = User.objects.create_user(
            "bina@example.com", first_name="Bina", last_name="KC"
        )
        unnamed = User.objects.create_user("hari.thapa@example.com")
        self.assertEqual(named.display_name, "Bina KC")
        self.assertEqual(unnamed.display_name, "hari.thapa")
