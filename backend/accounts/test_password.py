"""
Tests for changing a password and how passwords are stored (D-071).

Run inside Docker:
    docker compose exec backend python manage.py test accounts
"""

from django.contrib.auth.hashers import make_password
from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User

OLD = "Old-Pass-2026!"
NEW = "Brand-New-Pass-2026!"


class ChangePasswordTests(APITestCase):
    """POST /auth/password/ for a signed-in person."""

    def setUp(self):
        """A person with a password, signed in."""
        self.user = User.objects.create_user("sita@example.com", OLD)
        self.client.force_authenticate(self.user)

    def change(self, **data):
        """Send the change request."""
        return self.client.post(reverse("password-change"), data, format="json")

    def test_wrong_current_password_is_refused(self):
        """The current password must match."""
        response = self.change(current_password="nope", password=NEW)
        self.assertEqual(response.status_code, 400)
        self.assertIn("current_password", response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD))

    def test_weak_new_password_is_refused(self):
        """The sign-up rules apply to the new password."""
        response = self.change(current_password=OLD, password="12345678")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)

    def test_change_signs_out_other_devices_and_keeps_this_one(self):
        """Other refresh tokens are revoked; this device gets new tokens."""
        other_device = RefreshToken.for_user(self.user)
        response = self.change(current_password=OLD, password=NEW)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("access", response.data)
        self.assertTrue(
            BlacklistedToken.objects.filter(token__jti=other_device["jti"]).exists()
        )
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW))

    def test_google_account_sets_a_first_password(self):
        """No password yet: no current password needed."""
        self.user.set_unusable_password()
        self.user.save()
        self.assertFalse(self.client.get(reverse("me")).data["has_password"])
        self.assertEqual(self.change(password=NEW).status_code, 200)


class PasswordStorageTests(APITestCase):
    """SECURITY: passwords are stored only as Argon2 hashes."""

    def test_new_passwords_use_argon2(self):
        """The database holds an Argon2id hash, never the password."""
        user = User.objects.create_user("a@example.com", OLD)
        self.assertTrue(user.password.startswith("argon2$argon2id$"))
        self.assertNotIn(OLD, user.password)

    def test_older_hashes_upgrade_at_login(self):
        """A PBKDF2 hash from before still logs in and becomes Argon2."""
        user = User.objects.create_user("b@example.com")
        user.password = make_password(OLD, hasher="pbkdf2_sha256")
        user.save()
        response = self.client.post(
            reverse("login"), {"email": "b@example.com", "password": OLD}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.password.startswith("argon2$"))
