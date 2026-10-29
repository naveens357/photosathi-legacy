"""
Tests for required profile setup (D-045): unfinished professionals are
hidden everywhere until they complete their profile, and web addresses
can be typed without https://.

Run inside Docker:
    docker compose run --rm backend python manage.py test creators
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User

from .models import Album, Category, CreatorProfile, Package
from .setup import setup_missing
from .testing import make_listed


class ProfileSetupTests(APITestCase):
    """A new professional is unlisted until every setup step is done."""

    def setUp(self):
        """A brand-new photographer (signed up, nothing filled in) and a client."""
        self.user = User.objects.create_user(
            "naveen@example.com", role=User.Role.CREATOR, first_name="Naveen"
        )
        self.profile = CreatorProfile.objects.create(user=self.user)
        self.client_user = User.objects.create_user("sita@example.com")

    def search_ids(self):
        """Creator ids in public search."""
        return {
            c["id"] for c in self.client.get(reverse("creator-list")).data["results"]
        }

    def test_checklist_lists_every_missing_step(self):
        """A new profile misses bio, district, shoot types, package and work."""
        self.client.force_authenticate(self.user)
        data = self.client.get(reverse("creator-setup")).data
        self.assertFalse(data["listed"])
        self.assertEqual(
            [step["key"] for step in data["missing"]],
            ["bio", "district", "shoot_types", "package", "portfolio"],
        )

    def test_unfinished_profiles_are_hidden_everywhere(self):
        """Not in search, no public page, not in tile counts, not bookable."""
        self.assertNotIn(self.profile.pk, self.search_ids())
        detail = self.client.get(reverse("creator-detail", args=[self.profile.pk]))
        self.assertEqual(detail.status_code, 404)
        wedding = Category.objects.get(slug="wedding")
        self.profile.specialisations.add(wedding)
        rows = {
            r["slug"]: r for r in self.client.get(reverse("category-showcase")).data
        }
        self.assertEqual(rows["wedding"]["creator_count"], 0)

        self.client.force_authenticate(self.client_user)
        response = self.client.post(
            reverse("booking-list"),
            {
                "creator": self.profile.pk,
                "event_date": (timezone.localdate() + timedelta(days=9)).isoformat(),
                "event_district": "Kathmandu",
                "event_location": "Thamel",
                "offered_price_npr": 5000,
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("creator", response.data)

    def test_finishing_the_steps_lists_the_profile(self):
        """Each step done by the creator; the last one makes them public."""
        self.client.force_authenticate(self.user)
        self.client.patch(
            reverse("creator-me"),
            {
                "bio": "Wedding and portrait photographer based in Kathmandu Valley.",
                "district": "Kathmandu",
                "specialisations": ["wedding"],
            },
            format="json",
        )
        Package.objects.create(creator=self.profile, title="Day", price_npr=20000)
        self.profile.refresh_from_db()
        self.assertEqual(setup_missing(self.profile), ["portfolio"])
        self.assertNotIn(self.profile.pk, self.search_ids())
        album = Album.objects.create(creator=self.profile, title="Weddings")
        album.videos.create(url="https://youtu.be/x", embed_url="https://youtu.be/x")
        self.assertEqual(setup_missing(self.profile), [])
        self.assertIn(self.profile.pk, self.search_ids())
        data = self.client.get(reverse("creator-setup")).data
        self.assertTrue(data["listed"])

    def test_studio_needs_a_business_name(self):
        """For studios the business name is the name step."""
        studio = CreatorProfile.objects.create(
            user=User.objects.create_user("s@example.com", role=User.Role.CREATOR),
            kind=CreatorProfile.Kind.STUDIO,
        )
        self.assertIn("name", setup_missing(studio))
        studio.business_name = "Frames"
        studio.save()
        make_listed(studio)
        self.assertEqual(setup_missing(studio), [])

    def test_only_creators_have_a_checklist(self):
        """Clients get 403 from the setup endpoint."""
        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.get(reverse("creator-setup")).status_code, 403)


class WebAddressTests(APITestCase):
    """Addresses typed like "naveensubedi.com.np" are accepted (D-045)."""

    def setUp(self):
        """A creator editing their own profile."""
        self.user = User.objects.create_user(
            "naveen@example.com", role=User.Role.CREATOR, first_name="Naveen"
        )
        CreatorProfile.objects.create(user=self.user)
        self.client.force_authenticate(self.user)

    def test_https_is_added(self):
        """Website and social links get https:// when it's missing."""
        response = self.client.patch(
            reverse("creator-me"),
            {
                "website": "naveensubedi.com.np",
                "instagram_url": "instagram.com/naveen",
            },
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["website"], "https://naveensubedi.com.np")
        self.assertEqual(response.data["instagram_url"], "https://instagram.com/naveen")

    def test_full_links_and_empty_values_are_kept(self):
        """http:// stays http://, and clearing a link still works."""
        response = self.client.patch(
            reverse("creator-me"), {"website": "http://example.com", "tiktok_url": ""}
        )
        self.assertEqual(response.data["website"], "http://example.com")
        self.assertEqual(response.data["tiktok_url"], "")

    def test_nonsense_is_still_refused(self):
        """Something that isn't an address is still a clear error."""
        response = self.client.patch(reverse("creator-me"), {"website": "not a site"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("website", response.data)
