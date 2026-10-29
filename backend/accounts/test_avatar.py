"""
Tests for profile pictures and studio logos (D-041).

Run inside Docker:
    docker compose run --rm backend python manage.py test accounts
"""

import os
import shutil
import tempfile
from io import BytesIO
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APITestCase

from creators.models import CreatorProfile
from creators.testing import make_listed

from . import google
from .models import User

TEMP_MEDIA = tempfile.mkdtemp()


def image_bytes(width: int = 800, height: int = 500, fmt: str = "JPEG") -> bytes:
    """A plain test image, wider than tall so the square crop shows."""
    buffer = BytesIO()
    Image.new("RGB", (width, height), (30, 90, 200)).save(buffer, format=fmt)
    return buffer.getvalue()


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class AvatarUploadTests(APITestCase):
    """POST/DELETE /api/v1/auth/me/avatar/."""

    @classmethod
    def tearDownClass(cls):
        """Remove the temporary upload folder."""
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        """A client and a studio."""
        self.client_user = User.objects.create_user("sita@example.com")
        self.studio_user = User.objects.create_user(
            "frames@example.com", role=User.Role.CREATOR
        )
        self.studio = CreatorProfile.objects.create(
            user=self.studio_user,
            kind=CreatorProfile.Kind.STUDIO,
            business_name="Frames",
        )
        make_listed(self.studio)

    def upload(self, user, data: bytes, name: str = "me.jpg"):
        """`user` uploads `data` as their picture."""
        self.client.force_authenticate(user)
        return self.client.post(
            reverse("me-avatar"),
            {"image": SimpleUploadedFile(name, data, "image/jpeg")},
            format="multipart",
        )

    def test_upload_makes_a_square_webp(self):
        """Any role can upload; the file is a 400 px square WebP."""
        response = self.upload(self.client_user, image_bytes())
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["avatar"].endswith(".webp"))
        self.client_user.refresh_from_db()
        with Image.open(self.client_user.avatar.path) as saved:
            self.assertEqual(saved.size, (400, 400))
            self.assertEqual(saved.format, "WEBP")
            self.assertNotIn("exif", saved.info)

    def test_studio_logo_shows_on_its_profile_card(self):
        """A studio's logo comes back on its public creator profile."""
        self.upload(self.studio_user, image_bytes(fmt="PNG"), "logo.png")
        self.client.force_authenticate(None)
        response = self.client.get(reverse("creator-detail", args=[self.studio.pk]))
        self.assertTrue(response.data["avatar"].endswith(".webp"))

    def test_replacing_removes_the_old_file(self):
        """Uploading again keeps one file per person."""
        self.upload(self.client_user, image_bytes())
        self.client_user.refresh_from_db()
        first = self.client_user.avatar.path
        self.upload(self.client_user, image_bytes(300, 300))
        self.client_user.refresh_from_db()
        self.assertNotEqual(first, self.client_user.avatar.path)
        self.assertFalse(os.path.exists(first))

    def test_bad_files_are_refused(self):
        """Not an image, or no file at all, is a clear 400."""
        response = self.upload(self.client_user, b"not a picture")
        self.assertEqual(response.status_code, 400)
        self.assertIn("image", response.data)
        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.post(reverse("me-avatar")).status_code, 400)

    def test_delete_and_signed_out(self):
        """DELETE removes the picture; signed-out requests are refused."""
        self.upload(self.client_user, image_bytes())
        response = self.client.delete(reverse("me-avatar"))
        self.assertIsNone(response.data["avatar"])
        self.client.force_authenticate(None)
        self.assertEqual(self.client.delete(reverse("me-avatar")).status_code, 401)


class FakeResponse:
    """Stands in for urlopen's response."""

    def __init__(self, data: bytes):
        """Hold the bytes to return."""
        self.data = data

    def read(self, limit: int) -> bytes:
        """Return up to `limit` bytes."""
        return self.data[:limit]

    def __enter__(self):
        """Context manager entry."""
        return self

    def __exit__(self, *args):
        """Context manager exit."""
        return False


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class GooglePictureTests(APITestCase):
    """copy_google_picture (D-041)."""

    def setUp(self):
        """A Google user without a picture."""
        self.user = User.objects.create_user("ram@example.com")
        self.url = "https://lh3.googleusercontent.com/a/abc=s96-c"

    def test_copies_the_google_photo_once(self):
        """The photo is fetched in 400 px and stored as our own WebP."""
        with mock.patch.object(
            google, "urlopen", return_value=FakeResponse(image_bytes())
        ) as fetch:
            google.copy_google_picture(self.user, self.url)
        fetch.assert_called_once()
        self.assertTrue(fetch.call_args[0][0].endswith("=s400-c"))
        self.assertTrue(self.user.avatar.name.endswith(".webp"))

    def test_never_replaces_an_uploaded_picture(self):
        """Someone who uploaded a picture keeps it."""
        self.user.avatar.name = "avatars/mine.webp"
        with mock.patch.object(google, "urlopen") as fetch:
            google.copy_google_picture(self.user, self.url)
        fetch.assert_not_called()

    def test_only_google_hosts_are_fetched(self):
        """SECURITY: a forged picture URL can't make the server fetch other sites."""
        with mock.patch.object(google, "urlopen") as fetch:
            for url in [
                "http://lh3.googleusercontent.com/a/abc",
                "https://evil.example.com/x.jpg",
                "https://googleusercontent.com.evil.example/x.jpg",
                "https://127.0.0.1/admin",
            ]:
                google.copy_google_picture(self.user, url)
        fetch.assert_not_called()

    def test_failures_dont_break_sign_in(self):
        """Network errors and bad images are ignored."""
        with mock.patch.object(google, "urlopen", side_effect=OSError("offline")):
            google.copy_google_picture(self.user, self.url)
        with mock.patch.object(
            google, "urlopen", return_value=FakeResponse(b"not an image")
        ):
            google.copy_google_picture(self.user, self.url)
        self.assertFalse(self.user.avatar)
