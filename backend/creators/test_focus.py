"""
Tests for photo subject points and the work_in filter (D-075).

Run inside Docker:
    docker compose exec backend python manage.py test creators
"""

from django.test import SimpleTestCase
from django.urls import reverse
from PIL import Image, ImageDraw
from rest_framework.test import APITestCase

from accounts.models import User

from .focus import find_focus
from .models import Album, Category, CreatorProfile, Photo
from .testing import make_listed


class FindFocusTests(SimpleTestCase):
    """The point follows the person, not the middle of the frame."""

    def test_person_on_the_right_is_found(self):
        """A skin-toned figure on the right pulls the point right."""
        image = Image.new("RGB", (600, 400), (200, 200, 205))
        draw = ImageDraw.Draw(image)
        draw.ellipse((440, 60, 540, 170), fill=(214, 160, 120))  # face
        draw.rectangle((430, 170, 550, 390), fill=(190, 20, 40))  # red sari
        x, y = find_focus(image)
        self.assertGreater(x, 65)
        self.assertLess(y, 70)

    def test_plain_image_uses_the_default(self):
        """Nothing stands out: the usual upper-middle point."""
        self.assertEqual(
            find_focus(Image.new("RGB", (300, 300), (0, 0, 0))), (50.0, 40.0)
        )


class WorkInTests(APITestCase):
    """?work_in= lists only creators with photos in those shoot types."""

    def test_only_creators_with_that_work(self):
        """A wedding photographer is listed, with the wedding photo's focus."""
        wedding = Category.objects.get_or_create(
            slug="wedding", defaults={"name": "Wedding"}
        )[0]
        with_work, without = [
            make_listed(
                CreatorProfile.objects.create(
                    user=User.objects.create_user(f"{n}@example.com", role="creator")
                )
            )
            for n in ("couples", "bikes")
        ]
        album = Album.objects.create(
            creator=with_work, title="Weddings", category=wedding
        )
        Photo.objects.create(
            album=album,
            image="portfolio/x.webp",
            thumbnail="portfolio/x_thumb.webp",
            width=10,
            height=10,
            focus_x=70,
            focus_y=30,
        )
        results = self.client.get(reverse("creator-list"), {"work_in": "wedding"}).data[
            "results"
        ]
        self.assertEqual([c["id"] for c in results], [with_work.pk])
        self.assertEqual(results[0]["cover_focus"], [70, 30])
        self.assertNotIn(without.pk, [c["id"] for c in results])
