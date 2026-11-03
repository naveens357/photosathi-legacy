"""
Tests for D-070: influencer niches and reels, studio map locations, and
business details on client accounts.

Run inside Docker:
    docker compose exec backend python manage.py test creators
"""

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase
from django.urls import reverse
from rest_framework.test import APITestCase

from accounts.models import User
from bookings.serializers import person_name

from .media import check_map_location, map_urls, video_embed_url
from .models import CreatorProfile
from .testing import make_listed


class MapAndReelTests(SimpleTestCase):
    """Pure helpers: map links and reel embeds."""

    def test_full_maps_link_uses_its_coordinates(self):
        """A link with @lat,lng embeds that point and keeps the link."""
        link = "https://www.google.com/maps/place/Studio/@27.7172,85.3240,17z"
        embed, open_link = map_urls(link)
        self.assertIn("q=27.7172%2C85.3240", embed)
        self.assertEqual(open_link, link)

    def test_address_is_searched(self):
        """A typed address embeds a search and links to one."""
        embed, open_link = map_urls("Jhamsikhel, Lalitpur")
        self.assertIn("output=embed", embed)
        self.assertIn("query=Jhamsikhel", open_link)

    def test_short_links_only_open(self):
        """maps.app.goo.gl links can't be embedded, only opened."""
        embed, open_link = map_urls("https://maps.app.goo.gl/AbCdEf123")
        self.assertIsNone(embed)
        self.assertEqual(open_link, "https://maps.app.goo.gl/AbCdEf123")

    def test_links_elsewhere_are_refused(self):
        """SECURITY: only Google Maps links are accepted."""
        with self.assertRaises(ValidationError):
            check_map_location("https://evil.example/maps/place")
        self.assertEqual(check_map_location(" Thamel "), "Thamel")

    def test_instagram_and_tiktok_reels_embed(self):
        """Reels and TikTok videos get their embed players."""
        self.assertEqual(
            video_embed_url("https://www.instagram.com/reel/C9abc_DEF12/?igsh=x"),
            "https://www.instagram.com/reel/C9abc_DEF12/embed",
        )
        self.assertEqual(
            video_embed_url("https://www.tiktok.com/@foodie/video/7300000000000000001"),
            "https://www.tiktok.com/embed/v2/7300000000000000001",
        )


class InfluencerSearchTests(APITestCase):
    """Niches on profiles and in search."""

    def setUp(self):
        """A food creator and a travel creator."""
        self.food, self.travel = [
            make_listed(
                CreatorProfile.objects.create(
                    user=User.objects.create_user(f"{n}@example.com", role="creator"),
                    offers_content=True,
                    content_niches=[n],
                )
            )
            for n in ("food", "travel")
        ]

    def test_filter_by_niche(self):
        """?niche=food lists only food creators; unknown niches are ignored."""
        ids = lambda **p: {  # noqa: E731
            c["id"] for c in self.client.get(reverse("creator-list"), p).data["results"]
        }
        self.assertEqual(ids(niche="food"), {self.food.pk})
        self.assertEqual(ids(niche="nonsense"), {self.food.pk, self.travel.pk})

    def test_creator_saves_niches_and_map(self):
        """PATCH creators/me/ stores niches and a map location."""
        self.client.force_authenticate(self.food.user)
        response = self.client.patch(
            reverse("creator-me"),
            {"content_niches": ["food", "reviews", "food"], "map_location": "Thamel"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["content_niches"], ["food", "reviews"])
        self.assertIn("output=embed", response.data["map_embed_url"])

    def test_bad_map_link_refused(self):
        """A non-Google link is refused with a message."""
        self.client.force_authenticate(self.food.user)
        response = self.client.patch(
            reverse("creator-me"), {"map_location": "https://bit.ly/x"}, format="json"
        )
        self.assertEqual(response.status_code, 400)


class BusinessClientTests(APITestCase):
    """Clients hiring for a business show as that business."""

    def test_business_details_saved_and_shown(self):
        """PATCH auth/me sets the business; bookings name it."""
        user = User.objects.create_user("owner@example.com", first_name="Ram")
        self.client.force_authenticate(user)
        response = self.client.patch(
            reverse("me"),
            {"business_name": "Himalayan Java", "business_type": "restaurant"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        user.refresh_from_db()
        self.assertEqual(person_name(user), "Himalayan Java")


class InfluencerSetupTests(APITestCase):
    """An influencer can go live with niches instead of shoot types."""

    def test_niches_count_as_shoot_types(self):
        """No shoot types but a niche: listed in search."""
        from .setup import setup_missing

        user = User.objects.create_user("vlog@example.com", role="creator")
        profile = make_listed(CreatorProfile.objects.create(user=user))
        profile.specialisations.clear()
        self.assertIn("shoot_types", setup_missing(profile))
        profile.content_niches = ["food"]
        profile.save()
        self.assertNotIn("shoot_types", setup_missing(profile))
        ids = {
            c["id"] for c in self.client.get(reverse("creator-list")).data["results"]
        }
        self.assertIn(profile.pk, ids)


class InfluencerKindTests(APITestCase):
    """`kind=influencer` lists content creators only (D-070)."""

    def test_kind_influencer(self):
        """A photographer is left out; an influencer is listed."""
        photographer = make_listed(
            CreatorProfile.objects.create(
                user=User.objects.create_user("photo@example.com", role="creator")
            )
        )
        influencer = make_listed(
            CreatorProfile.objects.create(
                user=User.objects.create_user("vlog@example.com", role="creator"),
                offers_content=True,
            )
        )
        results = self.client.get(reverse("creator-list"), {"kind": "influencer"}).data
        ids = {c["id"] for c in results["results"]}
        self.assertIn(influencer.pk, ids)
        self.assertNotIn(photographer.pk, ids)


class FollowerTests(APITestCase):
    """D-073: sorting by followers and the admin's check."""

    def setUp(self):
        """Two influencers with different audiences."""
        self.small, self.big = [
            make_listed(
                CreatorProfile.objects.create(
                    user=User.objects.create_user(f"{n}@example.com", role="creator"),
                    offers_content=True,
                    followers=f,
                )
            )
            for n, f in (("small", 1000), ("big", 90000))
        ]

    def test_sort_by_followers(self):
        """ordering=followers lists the bigger audience first."""
        results = self.client.get(
            reverse("creator-list"), {"ordering": "followers", "kind": "influencer"}
        ).data["results"]
        self.assertEqual([c["id"] for c in results][:2], [self.big.pk, self.small.pk])

    def test_creator_cannot_check_own_numbers(self):
        """SECURITY: followers_checked is read-only for the creator."""
        self.client.force_authenticate(self.big.user)
        self.client.patch(
            reverse("creator-me"), {"followers_checked": True}, format="json"
        )
        self.big.refresh_from_db()
        self.assertFalse(self.big.followers_checked)

    def test_changing_numbers_clears_the_check(self):
        """A checked profile that changes its followers loses the mark."""
        CreatorProfile.objects.filter(pk=self.big.pk).update(followers_checked=True)
        self.client.force_authenticate(self.big.user)
        response = self.client.patch(
            reverse("creator-me"),
            {"followers": 95000, "avg_views": 20000},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(response.data["followers_checked"])
        self.assertEqual(response.data["avg_views"], 20000)

    def test_drone_service_filter(self):
        """service=drone lists drone pilots (D-072)."""
        CreatorProfile.objects.filter(pk=self.small.pk).update(offers_drone=True)
        ids = {
            c["id"]
            for c in self.client.get(
                reverse("creator-list"), {"service": "drone"}
            ).data["results"]
        }
        self.assertEqual(ids, {self.small.pk})


class InfluencerRuleTests(APITestCase):
    """D-073: influencers are listed only with a public 5k+ account."""

    def test_rule(self):
        """Below 5,000 or not public: not listed; both met: listed."""
        from .setup import setup_missing

        user = User.objects.create_user("new@example.com", role="creator")
        profile = make_listed(
            CreatorProfile.objects.create(user=user, offers_content=True)
        )
        listed_ids = lambda: {  # noqa: E731
            c["id"] for c in self.client.get(reverse("creator-list")).data["results"]
        }
        self.assertIn(profile.pk, listed_ids())
        CreatorProfile.objects.filter(pk=profile.pk).update(followers=4999)
        profile.refresh_from_db()
        self.assertIn("audience", setup_missing(profile))
        self.assertNotIn(profile.pk, listed_ids())
        CreatorProfile.objects.filter(pk=profile.pk).update(
            followers=5000, account_public=False
        )
        self.assertNotIn(profile.pk, listed_ids())

    def test_photographers_are_not_affected(self):
        """The rule applies only to creators who make content."""
        from .setup import setup_missing

        user = User.objects.create_user("photo2@example.com", role="creator")
        profile = make_listed(CreatorProfile.objects.create(user=user))
        self.assertNotIn("audience", setup_missing(profile))


class CheckedMarkTests(APITestCase):
    """D-073: changing the account itself clears the admin's check."""

    def test_new_account_link_clears_the_check(self):
        """Swapping the Instagram link loses the mark; ordering is stable."""
        user = User.objects.create_user("swap@example.com", role="creator")
        profile = make_listed(
            CreatorProfile.objects.create(user=user, offers_content=True)
        )
        CreatorProfile.objects.filter(pk=profile.pk).update(followers_checked=True)
        self.client.force_authenticate(user)
        response = self.client.patch(
            reverse("creator-me"),
            {"instagram_url": "https://www.instagram.com/someone.else"},
            format="json",
        )
        self.assertFalse(response.data["followers_checked"])
        setup = self.client.get(reverse("creator-setup")).data
        self.assertTrue(setup["influencer"])


class ShortMapLinkTests(SimpleTestCase):
    """Short share links are turned into full Maps addresses (D-075)."""

    def test_short_link_resolves_to_coordinates(self):
        """A Google redirect to a place gives a map with its coordinates."""
        from unittest import mock

        place = "https://www.google.com/maps/place/Studio/@27.6752,85.4202,17z"
        reply = mock.Mock(status_code=302, headers={"Location": place})
        with mock.patch("creators.media.requests.get", return_value=reply) as get:
            value = check_map_location("https://maps.app.goo.gl/AbC123")
        get.assert_called_once()
        self.assertEqual(value, place)
        self.assertIn("q=27.6752%2C85.4202", map_urls(value)[0])

    def test_redirect_elsewhere_is_not_trusted(self):
        """SECURITY: a redirect off Google keeps the short link."""
        from unittest import mock

        reply = mock.Mock(
            status_code=302, headers={"Location": "https://evil.example/x"}
        )
        with mock.patch("creators.media.requests.get", return_value=reply):
            value = check_map_location("https://maps.app.goo.gl/AbC123")
        self.assertEqual(value, "https://maps.app.goo.gl/AbC123")
