"""
Tests for packages, portfolio uploads (D-006), video links (D-008) and
creator search (D-017).

Run inside Docker:
    docker compose run --rm backend python manage.py test
"""

import shutil
import tempfile
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APITestCase

from accounts.models import User

from .media import video_embed_url
from .models import Album, Category, CreatorProfile, Package, Photo
from .testing import make_listed

TEMP_MEDIA = tempfile.mkdtemp()
DRIVE_ID = "1Z8AUFkGhaq9CI2r5pyGGfIgR6KLty1Jn"  # A real shared Drive file id shape.


def make_jpeg(width: int, height: int, gps: bool = False, rotate_tag: int = 1):
    """
    Build an in-memory JPEG upload, optionally with GPS and rotation EXIF.

    Returns:
        A SimpleUploadedFile like the one Django gives a view.
    """
    image = Image.new("RGB", (width, height), (200, 80, 40))
    exif = Image.Exif()
    exif[0x0112] = rotate_tag  # Orientation tag.
    if gps:
        exif[0x8825] = {1: "N", 2: (27.0, 42.0, 0.0)}  # GPSInfo: Kathmandu-ish.
    buffer = BytesIO()
    image.save(buffer, format="JPEG", exif=exif)
    return SimpleUploadedFile("holiday.jpg", buffer.getvalue(), "image/jpeg")


def make_creator(email: str, **profile_fields) -> CreatorProfile:
    """Create a Creator account with a profile."""
    user = User.objects.create_user(email, role=User.Role.CREATOR)
    return CreatorProfile.objects.create(user=user, **profile_fields)


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class PhotoUploadTests(APITestCase):
    """POST /api/v1/creators/me/photos/ and compression rules (D-006)."""

    @classmethod
    def tearDownClass(cls):
        """Remove the temporary upload folder."""
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        """A creator with one album, signed in."""
        self.profile = make_creator("lens@example.com")
        self.album = Album.objects.create(creator=self.profile, title="Weddings")
        self.client.force_authenticate(self.profile.user)
        self.url = reverse("my-photo-list")

    def upload(self, file, album=None):
        """Send a multipart upload to the photos endpoint."""
        return self.client.post(
            self.url,
            {"album": (album or self.album).pk, "file": file, "caption": "Mandap"},
            format="multipart",
        )

    def test_large_photo_is_resized_to_webp_with_thumbnail(self):
        """A 4000x3000 JPEG becomes a 2048 px WebP plus a 400 px thumbnail."""
        response = self.upload(make_jpeg(4000, 3000))
        self.assertEqual(response.status_code, 201, response.data)
        photo = Photo.objects.get()
        self.assertEqual((photo.width, photo.height), (2048, 1536))
        with Image.open(photo.image.path) as display:
            self.assertEqual(display.format, "WEBP")
        with Image.open(photo.thumbnail.path) as thumb:
            self.assertEqual(max(thumb.size), 400)
        self.assertTrue(response.data["image"].startswith("/media/portfolio/"))

    def test_gps_metadata_is_stripped(self):
        """SECURITY: no EXIF (so no GPS location) survives (D-006)."""
        self.upload(make_jpeg(800, 600, gps=True))
        with Image.open(Photo.objects.get().image.path) as display:
            self.assertEqual(len(display.getexif()), 0)

    def test_rotation_flag_is_applied(self):
        """A sideways phone photo (Orientation 6) comes out upright."""
        self.upload(make_jpeg(800, 600, rotate_tag=6))
        photo = Photo.objects.get()
        self.assertEqual((photo.width, photo.height), (600, 800))

    def test_non_image_is_rejected(self):
        """A text file pretending to be a JPEG gets a 400."""
        fake = SimpleUploadedFile("x.jpg", b"not an image", "image/jpeg")
        response = self.upload(fake)
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Photo.objects.exists())

    def test_cannot_upload_into_another_creators_album(self):
        """SECURITY: album ids of other creators are refused."""
        other = make_creator("other@example.com")
        other_album = Album.objects.create(creator=other, title="Theirs")
        response = self.upload(make_jpeg(100, 100), album=other_album)
        self.assertEqual(response.status_code, 400)

    def test_deleting_photo_removes_files(self):
        """Files leave the disk with the row, so the SSD doesn't fill (D-005)."""
        self.upload(make_jpeg(300, 300))
        photo = Photo.objects.get()
        storage, names = photo.image.storage, [photo.image.name, photo.thumbnail.name]
        response = self.client.delete(reverse("my-photo-detail", args=[photo.pk]))
        self.assertEqual(response.status_code, 204)
        self.assertFalse(any(storage.exists(name) for name in names))


class VideoLinkTests(APITestCase):
    """YouTube/Vimeo link handling (D-008)."""

    def test_embed_url_shapes(self):
        """Common pasted link shapes all become embeddable links."""
        cases = {
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10": (
                "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
            ),
            "https://youtu.be/dQw4w9WgXcQ": (
                "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
            ),
            f"https://drive.google.com/file/d/{DRIVE_ID}/view?usp=drive_link": (
                f"https://drive.google.com/file/d/{DRIVE_ID}/preview"
            ),
            "https://youtube.com/shorts/dQw4w9WgXcQ": (
                "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
            ),
            "https://vimeo.com/76979871": "https://player.vimeo.com/video/76979871",
        }
        for url, expected in cases.items():
            with self.subTest(url=url):
                self.assertEqual(video_embed_url(url), expected)

    def test_other_sites_are_rejected_by_the_api(self):
        """Only YouTube and Vimeo links are accepted."""
        profile = make_creator("vid@example.com")
        album = Album.objects.create(creator=profile, title="Films")
        self.client.force_authenticate(profile.user)
        response = self.client.post(
            reverse("my-video-list"),
            {"album": album.pk, "url": "https://evil.example.com/watch?v=abc"},
        )
        self.assertEqual(response.status_code, 400)


class PublicPortfolioTests(APITestCase):
    """The public profile shows albums with photos and videos."""

    def test_anonymous_visitor_sees_videos(self):
        """Regression: nested videos must not need a signed-in user."""
        profile = make_creator("show@example.com")
        album = Album.objects.create(creator=profile, title="Films")
        url = "https://youtu.be/dQw4w9WgXcQ"
        album.videos.create(url=url, embed_url=video_embed_url(url))
        make_listed(profile)
        response = self.client.get(reverse("creator-detail", args=[profile.pk]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["albums"][0]["videos"]), 1)


class PackageTests(APITestCase):
    """/api/v1/creators/me/packages/."""

    def setUp(self):
        """A signed-in creator."""
        self.profile = make_creator("pkg@example.com")
        self.client.force_authenticate(self.profile.user)

    def test_creator_adds_package_in_npr(self):
        """A package is saved against the creator's own profile."""
        response = self.client.post(
            reverse("my-package-list"),
            {
                "title": "Full-day wedding",
                "price_npr": 85000,
                "rate_type": "day",
                "category": "wedding",
            },
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Package.objects.get().creator, self.profile)

    def test_cannot_edit_another_creators_package(self):
        """SECURITY: someone else's package returns 404."""
        other = make_creator("rival@example.com")
        package = Package.objects.create(creator=other, title="X", price_npr=100)
        response = self.client.patch(
            reverse("my-package-detail", args=[package.pk]), {"price_npr": 1}
        )
        self.assertEqual(response.status_code, 404)


class SearchTests(APITestCase):
    """GET /api/v1/creators/ filters (README §3, MVP item 5)."""

    def setUp(self):
        """Two creators that differ on every filter."""
        wedding = Category.objects.get(slug="wedding")
        product = Category.objects.get(slug="product")
        self.pokhara = make_creator(
            "pokhara@example.com",
            district="Kaski",
            bio="Lakeside wedding stories",
            offers_video=True,
        )
        self.pokhara.specialisations.add(wedding)
        Package.objects.create(creator=self.pokhara, title="Day", price_npr=60000)
        self.ktm = make_creator(
            "ktm@example.com", district="Kathmandu", bio="Clean studio product shots"
        )
        self.ktm.specialisations.add(product)
        Package.objects.create(creator=self.ktm, title="Shoot", price_npr=15000)
        make_listed(self.pokhara)
        make_listed(self.ktm)

    def ids(self, **params) -> set[int]:
        """Profile ids returned for the given query parameters."""
        response = self.client.get(reverse("creator-list"), params)
        self.assertEqual(response.status_code, 200)
        return {item["id"] for item in response.data["results"]}

    def test_filters(self):
        """Each filter narrows the list to the right creator."""
        self.assertEqual(self.ids(category="wedding"), {self.pokhara.pk})
        self.assertEqual(self.ids(district="Kathmandu"), {self.ktm.pk})
        self.assertEqual(self.ids(service="video"), {self.pokhara.pk})
        self.assertEqual(self.ids(max_price=20000), {self.ktm.pk})
        self.assertEqual(self.ids(min_price=20000), {self.pokhara.pk})
        self.assertEqual(self.ids(q="wedding"), {self.pokhara.pk})
        self.assertEqual(self.ids(q="studio product"), {self.ktm.pk})

    def test_starting_price_and_ordering(self):
        """Cards show the cheapest package; price_low sorts by it."""
        response = self.client.get(reverse("creator-list"), {"ordering": "price_low"})
        results = response.data["results"]
        self.assertEqual([r["id"] for r in results], [self.ktm.pk, self.pokhara.pk])
        self.assertEqual(results[0]["starting_price_npr"], 15000)

    def test_bad_number_is_a_400(self):
        """A non-numeric budget is a clear error, not a crash."""
        response = self.client.get(reverse("creator-list"), {"max_price": "cheap"})
        self.assertEqual(response.status_code, 400)


class HomeShowcaseTests(APITestCase):
    """Category tiles and featured videos for the home page (D-028)."""

    def test_showcase_counts_creators_and_hides_inactive(self):
        """Counts only active creators; categories without work have no cover."""
        wedding = Category.objects.get(slug="wedding")
        active = make_creator("a@example.com")
        active.specialisations.add(wedding)
        banned = make_creator("b@example.com")
        banned.specialisations.add(wedding)
        banned.user.is_active = False
        banned.user.save()
        make_listed(active)
        make_listed(banned)
        rows = {
            r["slug"]: r for r in self.client.get(reverse("category-showcase")).data
        }
        self.assertEqual(rows["wedding"]["creator_count"], 1)
        self.assertIsNone(rows["wedding"]["cover"])

    def test_cover_prefers_an_album_of_that_shoot_type(self):
        """A real album of the shoot type beats a newer photo from a generalist."""
        wedding = Category.objects.get(slug="wedding")
        specialist = make_creator("w@example.com")
        album = Album.objects.create(
            creator=specialist, title="Weddings", category=wedding
        )
        Photo.objects.create(
            album=album, image="w.webp", thumbnail="w_t.webp", width=10, height=10
        )
        # Lists every shoot type and uploads later, but has no wedding album.
        generalist = make_creator("g@example.com")
        generalist.specialisations.set(Category.objects.all())
        other = Album.objects.create(creator=generalist, title="Misc")
        Photo.objects.create(
            album=other, image="g.webp", thumbnail="g_t.webp", width=10, height=10
        )
        make_listed(specialist)
        make_listed(generalist)
        rows = {
            r["slug"]: r for r in self.client.get(reverse("category-showcase")).data
        }
        self.assertTrue(rows["wedding"]["cover_image"].endswith("w.webp"))
        # Shoot types without an album still fall back to the generalist.
        self.assertTrue(rows["portrait"]["cover_image"].endswith("g.webp"))

    def test_tile_hero_and_story_get_different_photos(self):
        """
        D-058: the first three photos of a shoot type's album go to the tile,
        the hero and the story, so the home page never repeats a photo.
        """
        events = Category.objects.get(slug="event")
        profile = make_creator("e@example.com")
        album = Album.objects.create(creator=profile, title="Events", category=events)
        for n in range(4):
            Photo.objects.create(
                album=album,
                image=f"e{n}.webp",
                thumbnail=f"e{n}_t.webp",
                width=10,
                height=10,
            )
        make_listed(profile)
        # Several shoot types listed: each photo must still count once.
        profile.specialisations.add(*Category.objects.all()[:4])
        row = {
            r["slug"]: r for r in self.client.get(reverse("category-showcase")).data
        }["event"]
        self.assertTrue(row["cover"].endswith("e0_t.webp"))
        self.assertTrue(row["hero_image"].endswith("e1.webp"))
        self.assertTrue(row["story"].endswith("e2_t.webp"))

    def test_featured_videos_are_public(self):
        """Newest videos from visible creators, with creator name."""
        profile = make_creator("v@example.com")
        album = Album.objects.create(creator=profile, title="Films")
        url = "https://youtu.be/dQw4w9WgXcQ"
        album.videos.create(url=url, embed_url=video_embed_url(url))
        make_listed(profile)
        data = self.client.get(reverse("featured-videos")).data
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["creator_id"], profile.pk)
