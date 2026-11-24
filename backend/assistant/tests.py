"""
Tests for the assistant (D-077): reading searches, BS dates,
recommendations, the team matcher and the optional language model.

Run inside Docker:
    docker compose exec backend python manage.py test assistant
"""

from datetime import date
from unittest import mock

from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import Category, CreatorProfile, Favourite, Package
from creators.testing import make_listed
from projects.models import Project

from .nepali_dates import bs_to_ad, next_bs_date
from .parser import parse, read_budget

TODAY = date(2026, 11, 22)  # BS 2083 Mangsir 6.
SHOOT_TYPES = [
    ("wedding", "Wedding"),
    ("pre-wedding", "Pre-wedding"),
    ("product", "Product"),
    ("bratabandha", "Bratabandha"),
    ("music-video", "Music Video"),
]


class NepaliDateTests(SimpleTestCase):
    """BS to AD with the same table as the website (D-064)."""

    def test_known_dates(self):
        """Matches nepali-date-converter for start of year and Mangsir."""
        self.assertEqual(bs_to_ad(2080, 0, 1), date(2023, 4, 14))
        self.assertEqual(bs_to_ad(2083, 7, 12), date(2026, 11, 28))

    def test_impossible_days_are_refused(self):
        """32 Mangsir and years outside the table give None."""
        self.assertIsNone(bs_to_ad(2083, 7, 32))
        self.assertIsNone(bs_to_ad(2099, 0, 1))

    def test_next_occurrence(self):
        """A month already passed this year means next year's."""
        self.assertEqual(next_bs_date(7, 12, TODAY), date(2026, 11, 28))
        self.assertGreater(next_bs_date(7, 1, TODAY), TODAY)


class ParserTests(SimpleTestCase):
    """Plain words to the search page's filters."""

    def read(self, text):
        """Parse with the fixed shoot types and day."""
        return parse(text, SHOOT_TYPES, TODAY).params()

    def test_full_sentence(self):
        """Shoot type, service, town, lakh budget and a BS date."""
        self.assertEqual(
            self.read(
                "Wedding photographer in Pokhara under 1 lakh free on 12 Mangsir"
            ),
            {
                "category": "wedding",
                "service": "photo",
                "district": "Kaski",
                "max_price": "100000",
                "available_on": "2026-11-28",
            },
        )

    def test_longest_shoot_type_wins(self):
        """ "Pre-wedding" is not read as "wedding"."""
        self.assertEqual(self.read("pre-wedding shoot")["category"], "pre-wedding")

    def test_local_words(self):
        """Bartaman is Bratabandha; ktm is Kathmandu."""
        params = self.read("photographer for bartaman in ktm")
        self.assertEqual(params["category"], "bratabandha")
        self.assertEqual(params["district"], "Kathmandu")

    def test_budget_forms(self):
        """k, lakh, hajar, ranges, and small numbers that aren't prices."""
        self.assertEqual(read_budget("under 60k"), (None, 60000))
        self.assertEqual(read_budget("budget 1.5 lakh"), (None, 150000))
        self.assertEqual(read_budget("between 40 and 80 hajar"), (40000, 80000))
        self.assertEqual(read_budget("over 2 lakh"), (200000, None))
        self.assertEqual(read_budget("for 2 days"), (None, None))

    def test_date_ranges_and_weekdays(self):
        """ "12-14 Mangsir" is three days; "tomorrow" and weekdays work."""
        days = self.read("free from 12-14 mangsir")["available_on"].split(",")
        self.assertEqual(days, ["2026-11-28", "2026-11-29", "2026-11-30"])
        self.assertEqual(self.read("tomorrow")["available_on"], "2026-11-23")
        self.assertEqual(self.read("next saturday")["available_on"], "2026-11-28")

    def test_past_days_are_dropped(self):
        """A day already gone this year moves to next year, never the past."""
        self.assertEqual(self.read("on 1 November")["available_on"], "2027-11-01")

    def test_influencer_niche(self):
        """Food influencer: content service and food niche, not Product."""
        params = self.read("food influencer for my cafe")
        self.assertEqual(params["service"], "content")
        self.assertEqual(params["niche"], "food")
        self.assertNotIn("category", params)

    def test_photo_and_video_means_both(self):
        """Asking for both doesn't filter to one."""
        self.assertNotIn("service", self.read("photo and video for a wedding"))

    def test_nothing_to_read(self):
        """Small talk gives no filters."""
        self.assertEqual(self.read("hello there"), {})


def creator(email, *, district="Kathmandu", price=50000, categories=(), **fields):
    """A listed creator with a package and shoot types."""
    user = User.objects.create_user(email, role="creator")
    profile = CreatorProfile.objects.create(user=user, district=district, **fields)
    make_listed(profile)
    Package.objects.filter(creator=profile).delete()
    Package.objects.create(creator=profile, title="Day", price_npr=price)
    if categories:
        profile.specialisations.set(categories)
    return profile


class RecommendationTests(APITestCase):
    """Similar creators and "for you"."""

    def setUp(self):
        """Two wedding photographers and a product photographer."""
        self.wedding = Category.objects.get_or_create(
            slug="wedding", defaults={"name": "Wedding"}
        )[0]
        self.product = Category.objects.get_or_create(
            slug="product", defaults={"name": "Product"}
        )[0]
        self.ram = creator("ram@example.com", categories=[self.wedding])
        self.sita = creator("sita@example.com", price=55000, categories=[self.wedding])
        self.hari = creator(
            "hari@example.com",
            district="Morang",
            price=400000,
            categories=[self.product],
        )

    def test_similar_ranks_by_fit_with_reasons(self):
        """A wedding photographer's closest match is the other one."""
        response = self.client.get(reverse("creator-similar", args=[self.ram.pk]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["id"], self.sita.pk)
        self.assertIn("Shoots Wedding", response.data[0]["reasons"])
        self.assertNotIn(self.ram.pk, [c["id"] for c in response.data])

    def test_for_you_uses_saved_creators(self):
        """Saving a wedding photographer recommends the other, not the saved one."""
        client = User.objects.create_user("bina@example.com")
        Favourite.objects.create(user=client, creator=self.ram)
        self.client.force_authenticate(client)
        data = self.client.get(reverse("ai-for-you")).data
        self.assertEqual(data["basis"], "history")
        self.assertEqual(data["results"][0]["id"], self.sita.pk)
        self.assertNotIn(self.ram.pk, [c["id"] for c in data["results"]])

    def test_for_you_without_history_is_popular(self):
        """New accounts get top-rated creators."""
        self.client.force_authenticate(User.objects.create_user("new@example.com"))
        self.assertEqual(
            self.client.get(reverse("ai-for-you")).data["basis"], "popular"
        )

    def test_for_you_needs_sign_in(self):
        """SECURITY: recommendations are per account."""
        self.assertEqual(self.client.get(reverse("ai-for-you")).status_code, 401)


class SmartSearchTests(APITestCase):
    """GET /api/v1/ai/search/."""

    def test_returns_filters(self):
        """The page gets query parameters for the normal search."""
        Category.objects.get_or_create(slug="wedding", defaults={"name": "Wedding"})
        response = self.client.get(
            reverse("ai-search"), {"q": "wedding photographer in Pokhara"}
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["filters"]["district"], "Kaski")
        self.assertEqual(response.data["engine"], "rules")
        self.assertTrue(response.data["understood"])

    def test_empty_query(self):
        """Nothing typed is a 400 with a message."""
        self.assertEqual(self.client.get(reverse("ai-search")).status_code, 400)


@override_settings(AI_API_URL="https://ai.example/v1", AI_MODEL="test-model")
class LanguageModelTests(APITestCase):
    """The optional model only fills gaps, and is never trusted."""

    def reply(self, content):
        """A fake OpenAI-style response."""
        response = mock.Mock()
        response.json.return_value = {"choices": [{"message": {"content": content}}]}
        response.raise_for_status.return_value = None
        return response

    def test_model_fills_gaps_with_valid_values_only(self):
        """A good district is used; an invented service is dropped."""
        answer = (
            '```json\n{"district": "Kaski", "service": "hacker", '
            '"max_price": 90000}\n```'
        )
        with mock.patch("assistant.llm.requests.post", return_value=self.reply(answer)):
            response = self.client.get(
                reverse("ai-search"), {"q": "someone near phewa lake for my wedding"}
            )
        filters = response.data["filters"]
        self.assertEqual(response.data["engine"], "ai")
        self.assertEqual(filters["district"], "Kaski")
        self.assertEqual(filters["max_price"], "90000")
        self.assertNotIn("service", filters)

    def test_rules_win_over_the_model(self):
        """A district the person typed is never replaced."""
        answer = '{"district": "Jhapa"}'
        with mock.patch("assistant.llm.requests.post", return_value=self.reply(answer)):
            response = self.client.get(
                reverse("ai-search"), {"q": "photographer in Pokhara"}
            )
        self.assertEqual(response.data["filters"]["district"], "Kaski")

    def test_failure_falls_back(self):
        """A down service still gives the free engine's answer."""
        import requests

        with mock.patch(
            "assistant.llm.requests.post", side_effect=requests.Timeout("slow")
        ):
            response = self.client.get(
                reverse("ai-search"), {"q": "photographer in Pokhara"}
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["engine"], "rules")
        self.assertEqual(response.data["filters"]["district"], "Kaski")


class TeamTests(APITestCase):
    """POST /api/v1/ai/team/."""

    def setUp(self):
        """A café owner's project and creators for two roles."""
        self.owner = User.objects.create_user("cafe@example.com")
        self.project = Project.objects.create(
            owner=self.owner,
            title="Café launch",
            brief="Launch video and Instagram reels for our new café",
            district="Kaski",
        )
        self.filmer = creator(
            "film@example.com", district="Kaski", offers_photo=False, offers_video=True
        )
        self.vlogger = creator(
            "vlog@example.com",
            district="Kaski",
            offers_photo=False,
            offers_content=True,
            content_niches=["food"],
        )
        self.busy = creator(
            "busy@example.com", district="Kaski", offers_photo=False, offers_video=True
        )

    def test_roles_and_creators_for_a_project(self):
        """Reels need a content creator, a launch video a videographer."""
        self.client.force_authenticate(self.owner)
        response = self.client.post(
            reverse("ai-team"), {"project": self.project.pk}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        roles = {r["role"]: r for r in response.data["roles"]}
        self.assertEqual(set(roles), {"content", "videographer"})
        self.assertEqual(roles["content"]["creators"][0]["id"], self.vlogger.pk)
        self.assertIn(
            "Makes food and restaurants content",
            roles["content"]["creators"][0]["reasons"],
        )
        self.assertEqual(roles["content"]["project_role"], "content")

    def test_busy_creators_are_left_out(self):
        """Someone marked busy on the brief's day isn't suggested."""
        from bookings.models import BusyDate

        BusyDate.objects.create(creator=self.busy, date=date(2026, 12, 20))
        self.client.force_authenticate(self.owner)
        response = self.client.post(
            reverse("ai-team"),
            {"brief": "Launch video in Pokhara on 2026-12-20"},
            format="json",
        )
        ids = [c["id"] for r in response.data["roles"] for c in r["creators"]]
        self.assertIn(self.filmer.pk, ids)
        self.assertNotIn(self.busy.pk, ids)

    def test_only_the_owner(self):
        """SECURITY: someone else's project brief can't be read this way."""
        self.client.force_authenticate(User.objects.create_user("x@example.com"))
        response = self.client.post(
            reverse("ai-team"), {"project": self.project.pk}, format="json"
        )
        self.assertEqual(response.status_code, 403)

    def test_brief_too_short(self):
        """A brief needs a sentence."""
        self.client.force_authenticate(self.owner)
        response = self.client.post(reverse("ai-team"), {"brief": "hi"}, format="json")
        self.assertEqual(response.status_code, 400)


class DevanagariTests(SimpleTestCase):
    """D-081: searches typed in Nepali script."""

    def test_words_and_digits_are_read(self):
        """Places, shoot types, services, months, money and digits."""
        params = parse(
            "मंसिर १२ मा पोखरामा बिहेको भिडियो, १ लाख भन्दा कम", SHOOT_TYPES, TODAY
        ).params()
        self.assertEqual(
            params,
            {
                "category": "wedding",
                "service": "video",
                "district": "Kaski",
                "max_price": "100000",
                "available_on": "2026-11-28",
            },
        )

    def test_english_text_is_unchanged(self):
        """Text without Nepali script goes through untouched."""
        from .devanagari import normalize

        self.assertEqual(normalize("Wedding in Pokhara"), "Wedding in Pokhara")


class InfluencerNicheTests(SimpleTestCase):
    """D-081: a niche replaces the shoot type in influencer searches."""

    def test_travel_vlogger_has_no_shoot_type(self):
        """ "Travel" is the niche, not the Travel and Landscape shoot type."""
        params = parse(
            "travel vlogger for my hotel",
            [*SHOOT_TYPES, ("travel-and-landscape", "Travel and Landscape")],
            TODAY,
        ).params()
        self.assertEqual(params.get("niche"), "travel")
        self.assertNotIn("category", params)


class BriefRoleTests(SimpleTestCase):
    """D-081: no guessed photographer for briefs that aren't about a shoot."""

    def test_roles(self):
        """A shoot gets a photographer; an off-topic question gets nothing."""
        from .team import roles_from_rules

        self.assertEqual(
            list(roles_from_rules("a photoshoot in pokhara", None)), ["photographer"]
        )
        self.assertEqual(
            roles_from_rules("a shoot for my family", None).keys(), {"photographer"}
        )
        self.assertEqual(roles_from_rules("what is the capital of france?", None), {})
