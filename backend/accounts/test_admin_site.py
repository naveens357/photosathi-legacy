"""
Tests for the admin site's sign-in protection (D-059): the failed-login
limit, the authenticator-app step and the `admin_2fa` setup command.

Run inside Docker:
    docker compose exec backend python manage.py test accounts
"""

from io import StringIO

from django.contrib import admin
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import RequestFactory, TestCase
from django_otp.admin import OTPAdminSite
from django_otp.oath import totp
from django_otp.plugins.otp_totp.models import TOTPDevice

from .admin_site import MAX_FAILED_LOGINS, TwoStepAdminSite
from .models import User


class AdminLoginLimitTests(TestCase):
    """SECURITY: repeated wrong passwords lock the admin login for a while."""

    def setUp(self):
        """An admin account and an empty failure count."""
        cache.clear()
        self.admin = User.objects.create_superuser(
            "boss@example.com", "Right-Pass-2026!"
        )

    def attempt(self, password):
        """
        POST the admin login form; returns the response.

        When the site asks for an authenticator code (ADMIN_2FA, on
        whenever DEBUG is off, as in CI), a valid code is sent too, so
        only the password decides whether the login works.
        """
        data = {"username": "boss@example.com", "password": password}
        if isinstance(admin.site, OTPAdminSite):
            device, _ = TOTPDevice.objects.get_or_create(
                user=self.admin, defaults={"name": "Test app"}
            )
            data["otp_device"] = device.persistent_id
            data["otp_token"] = f"{totp(device.bin_key):06d}"
        return self.client.post("/admin/login/", data)

    def test_locks_after_too_many_failures(self):
        """After 5 failures even the right password is refused with 429."""
        for _ in range(MAX_FAILED_LOGINS):
            self.assertEqual(self.attempt("wrong").status_code, 200)
        self.assertEqual(self.attempt("Right-Pass-2026!").status_code, 429)

    def test_success_clears_the_count(self):
        """A good login resets the count, so old typos don't add up."""
        for _ in range(MAX_FAILED_LOGINS - 1):
            self.attempt("wrong")
        self.assertEqual(self.attempt("Right-Pass-2026!").status_code, 302)
        self.client.logout()
        self.assertEqual(self.attempt("wrong").status_code, 200)


class TwoStepAdminTests(TestCase):
    """With ADMIN_2FA on, a password alone doesn't open the admin."""

    def setUp(self):
        """A superuser."""
        self.admin = User.objects.create_superuser(
            "boss@example.com", "Right-Pass-2026!"
        )

    def test_password_only_session_is_not_enough(self):
        """A signed-in admin who skipped the code step has no admin access."""
        request = RequestFactory().get("/admin/")
        request.user = self.admin
        request.user.is_verified = lambda: False  # Set by OTPMiddleware.
        self.assertFalse(TwoStepAdminSite().has_permission(request))
        request.user.is_verified = lambda: True
        self.assertTrue(TwoStepAdminSite().has_permission(request))

    def test_anonymous_has_no_access(self):
        """Nobody signed out gets in, whatever the site class."""
        request = RequestFactory().get("/admin/")
        request.user = AnonymousUser()
        self.assertFalse(admin.site.has_permission(request))

    def test_setup_command_creates_one_device(self):
        """`admin_2fa` prints a key and replaces any older device."""
        out = StringIO()
        call_command("admin_2fa", "boss@example.com", stdout=out)
        call_command("admin_2fa", "boss@example.com", stdout=StringIO())
        self.assertEqual(TOTPDevice.objects.filter(user=self.admin).count(), 1)
        self.assertIn("otpauth://", out.getvalue())

    def test_setup_command_refuses_non_admins(self):
        """Only staff accounts can get an admin device."""
        User.objects.create_user("bina@example.com")
        with self.assertRaises(CommandError):
            call_command("admin_2fa", "bina@example.com", stdout=StringIO())
