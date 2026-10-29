"""
Tests for the creators app: categories and creator profiles.

Run inside Docker:
    docker compose run --rm backend python manage.py test
"""

from django.urls import reverse
from rest_framework.test import APITestCase

from accounts.models import User

from .choices import DISTRICTS_BY_PROVINCE
from .models import Category, CreatorProfile
from .testing import make_listed


class DistrictListTests(APITestCase):
    """The fixed district list (D-015)."""

    def test_has_77_unique_districts_in_7_provinces(self):
        """Nepal has 77 districts in 7 provinces; no duplicates allowed."""
        all_districts = [d for ds in DISTRICTS_BY_PROVINCE.values() for d in ds]
        self.assertEqual(len(DISTRICTS_BY_PROVINCE), 7)
        self.assertEqual(len(all_districts), 77)
        self.assertEqual(len(set(all_districts)), 77)


class CategoryTests(APITestCase):
    """GET /api/v1/categories/."""

    def test_seeded_categories_are_public(self):
        """The starting categories are listed without logging in."""
        response = self.client.get(reverse("category-list"))
        self.assertEqual(response.status_code, 200)
        slugs = [category["slug"] for category in response.data]
        self.assertIn("wedding", slugs)

    def test_hidden_categories_are_not_listed(self):
        """A category an admin hid is left out."""
        Category.objects.filter(slug="wedding").update(is_active=False)
        response = self.client.get(reverse("category-list"))
        self.assertNotIn("wedding", [c["slug"] for c in response.data])


class ChoicesTests(APITestCase):
    """GET /api/v1/choices/."""

    def test_lists_are_public_and_complete(self):
        """Front ends get every district, language and rate type."""
        response = self.client.get(reverse("choices"))
        self.assertEqual(response.status_code, 200)
        districts = [d for ds in response.data["districts"].values() for d in ds]
        self.assertEqual(len(districts), 77)
        self.assertIn(
            {"value": "nepali", "label": "Nepali"}, response.data["languages"]
        )
        self.assertEqual(len(response.data["rate_types"]), 3)


class MyCreatorProfileTests(APITestCase):
    """GET / PATCH /api/v1/creators/me/."""

    url = reverse("creator-me")

    def setUp(self):
        """Sign in as a new Creator."""
        self.creator = User.objects.create_user(
            "maya@example.com", role=User.Role.CREATOR, first_name="Maya"
        )
        self.client.force_authenticate(self.creator)

    def test_profile_is_created_on_first_open(self):
        """A creator with no profile gets an empty one on first GET."""
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(CreatorProfile.objects.filter(user=self.creator).exists())
        self.assertEqual(response.data["display_name"], "Maya")

    def test_creator_can_fill_in_profile(self):
        """All MVP profile fields can be saved (README §3)."""
        response = self.client.patch(
            self.url,
            {
                "bio": "Wedding photographer based in Pokhara.",
                "district": "Kaski",
                "city": "Pokhara",
                "specialisations": ["wedding", "pre-wedding"],
                "gear": "Sony A7 IV, 24-70mm f/2.8, DJI Mini 4",
                "languages": ["nepali", "english", "nepali"],
                "offers_video": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        profile = CreatorProfile.objects.get(user=self.creator)
        self.assertEqual(profile.district, "Kaski")
        self.assertEqual(profile.languages, ["nepali", "english"])
        self.assertEqual(
            sorted(profile.specialisations.values_list("slug", flat=True)),
            ["pre-wedding", "wedding"],
        )

    def test_rejects_unknown_district_and_language(self):
        """Only values from the fixed lists are accepted (D-015)."""
        response = self.client.patch(
            self.url, {"district": "KTM", "languages": ["klingon"]}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("district", response.data)
        self.assertIn("languages", response.data)

    def test_rejects_hidden_category(self):
        """A creator can't pick a category an admin has hidden."""
        Category.objects.filter(slug="wedding").update(is_active=False)
        response = self.client.patch(
            self.url, {"specialisations": ["wedding"]}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_must_offer_photo_or_video(self):
        """Turning off both services is refused."""
        response = self.client.patch(
            self.url, {"offers_photo": False, "offers_video": False}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_creator_cannot_verify_themselves(self):
        """SECURITY: `is_verified` is ignored when sent by the creator."""
        self.client.patch(self.url, {"is_verified": True}, format="json")
        self.assertFalse(CreatorProfile.objects.get(user=self.creator).is_verified)

    def test_clients_and_anonymous_users_are_refused(self):
        """SECURITY: only Creators can open /creators/me/."""
        client_user = User.objects.create_user("bina@example.com")
        self.client.force_authenticate(client_user)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)


class PublicCreatorProfileTests(APITestCase):
    """GET /api/v1/creators/ and /api/v1/creators/<id>/."""

    def setUp(self):
        """Create one visible creator profile."""
        self.creator = User.objects.create_user(
            "anil@example.com", role=User.Role.CREATOR
        )
        self.profile = make_listed(
            CreatorProfile.objects.create(user=self.creator, district="Kathmandu")
        )

    def test_anyone_can_list_and_view_profiles(self):
        """Profiles are public so clients can browse before signing up."""
        listing = self.client.get(reverse("creator-list"))
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        detail = self.client.get(reverse("creator-detail", args=[self.profile.pk]))
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["district"], "Kathmandu")
        self.assertNotIn("email", detail.data)

    def test_deactivated_creator_is_hidden(self):
        """SECURITY: a banned (inactive) creator vanishes from public views."""
        self.creator.is_active = False
        self.creator.save()
        self.assertEqual(self.client.get(reverse("creator-list")).data["count"], 0)
        detail = self.client.get(reverse("creator-detail", args=[self.profile.pk]))
        self.assertEqual(detail.status_code, 404)

    def test_public_endpoints_are_read_only(self):
        """Nobody can edit a profile through the public detail URL."""
        self.client.force_authenticate(self.creator)
        response = self.client.patch(
            reverse("creator-detail", args=[self.profile.pk]), {"bio": "x"}
        )
        self.assertEqual(response.status_code, 405)
