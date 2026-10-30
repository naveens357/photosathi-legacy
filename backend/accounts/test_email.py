"""
Email verification and password reset tests (D-053).

Django's test runner swaps in an in-memory mail box (`mail.outbox`), so
these read the links straight out of the sent emails.

Run inside Docker:
    docker compose exec backend python manage.py test accounts
"""

import re
from datetime import timedelta
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase
from rest_framework.throttling import ScopedRateThrottle

from creators.models import CreatorProfile
from creators.setup import listed, setup_missing
from creators.testing import make_listed

from .google import user_from_google
from .models import User
from .views import SignUpEmailThrottle

PASSWORD = "Strong-Test-Pass-2026"
NEW_PASSWORD = "Another-Strong-Pass-2026"


def link_parts(email) -> tuple[str, str, str]:
    """The path, uid and token of the link in a sent email."""
    match = re.search(r"http\S+?(/[\w-]+)\?uid=(\S+?)&token=(\S+)", email.body)
    return match.group(1), match.group(2), match.group(3)


class VerificationTests(APITestCase):
    """Sign-up sends a link; opening it confirms the account."""

    def setUp(self):
        """Empty throttle history, and a sign-up through the API."""
        cache.clear()
        response = self.client.post(
            reverse("register"),
            {"email": "Sita@Example.com", "password": PASSWORD, "first_name": "Sita"},
        )
        self.assertEqual(response.status_code, 201)
        self.assertFalse(response.data["user"]["email_verified"])
        self.user = User.objects.get(email="sita@example.com")

    def confirm(self, uid, token):
        """Open a verification link, signed out."""
        return APIClient().post(reverse("verify-email"), {"uid": uid, "token": token})

    def test_sign_up_emails_a_link_that_works_once(self):
        """The link confirms the email, then stops working."""
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["sita@example.com"])
        path, uid, token = link_parts(mail.outbox[0])
        self.assertEqual(path, "/verify-email")
        self.assertEqual(self.confirm(uid, token).status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.email_verified)
        # Opened again: nothing changes, and it says so instead of "expired".
        again = self.confirm(uid, token)
        self.assertEqual(again.status_code, 200)
        self.assertIn("already", again.data["detail"])

    def test_bad_links_are_refused(self):
        """Wrong tokens, junk ids and reset tokens don't verify."""
        _, uid, token = link_parts(mail.outbox[0])
        self.assertEqual(self.confirm(uid, token[:-2] + "xx").status_code, 400)
        self.assertEqual(self.confirm("!!", token).status_code, 400)
        self.assertEqual(self.confirm("", "").status_code, 400)
        self.client.post(reverse("password-reset"), {"email": "sita@example.com"})
        _, reset_uid, reset_token = link_parts(mail.outbox[-1])
        self.assertEqual(self.confirm(reset_uid, reset_token).status_code, 400)
        self.user.refresh_from_db()
        self.assertFalse(self.user.email_verified)

    def test_links_expire_after_a_day(self):
        """A link older than PASSWORD_RESET_TIMEOUT is refused."""
        _, uid, token = link_parts(mail.outbox[0])
        later = timezone.now() + timedelta(days=2)
        with mock.patch(
            "django.contrib.auth.tokens.PasswordResetTokenGenerator._now",
            return_value=later.replace(tzinfo=None),
        ):
            self.assertEqual(self.confirm(uid, token).status_code, 400)

    def test_resend_needs_sign_in_and_is_rate_limited(self):
        """Only the signed-in person can resend, a few times an hour."""
        url = reverse("verify-email-resend")
        self.assertEqual(APIClient().post(url).status_code, 401)
        self.client.force_authenticate(self.user)
        with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", {"email": "2/h"}):
            self.assertEqual(self.client.post(url).status_code, 200)
            self.assertEqual(self.client.post(url).status_code, 200)
            self.assertEqual(self.client.post(url).status_code, 429)
        self.assertEqual(len(mail.outbox), 3)

    def test_unverified_hirer_cannot_contact_creators(self):
        """Chats, bookings and projects wait for a confirmed email."""
        creator = User.objects.create_user("ram@example.com", role=User.Role.CREATOR)
        profile = make_listed(CreatorProfile.objects.create(user=creator))
        self.client.force_authenticate(self.user)
        day = (timezone.localdate() + timedelta(days=10)).isoformat()
        attempts = [
            (reverse("conversation-list"), {"creator": profile.pk}),
            (
                reverse("booking-list"),
                {
                    "creator": profile.pk,
                    "event_date": day,
                    "event_district": "Kathmandu",
                    "event_location": "Thamel",
                    "offered_price_npr": 5000,
                },
            ),
            (reverse("project-list"), {"title": "Launch reel"}),
        ]
        for url, data in attempts:
            response = self.client.post(url, data)
            self.assertEqual(response.status_code, 403, url)
            self.assertEqual(response.data["detail"].code, "email_unverified")
        self.user.email_verified = True
        self.user.save()
        for url, data in attempts:
            self.assertIn(self.client.post(url, data).status_code, (200, 201), url)

    def test_unverified_professional_is_not_listed(self):
        """A confirmed email is a setup step; until then nobody sees them."""
        self.user.role = User.Role.CREATOR
        self.user.save()
        profile = make_listed(CreatorProfile.objects.create(user=self.user))
        self.user.email_verified = False
        self.user.save()
        self.assertEqual(setup_missing(profile), ["email"])
        self.assertFalse(listed(CreatorProfile.objects.filter(pk=profile.pk)).exists())

    def test_google_and_seeded_accounts_start_verified(self):
        """Only password sign-ups need the link."""
        self.assertTrue(User.objects.create_user("x@example.com").email_verified)

    def test_google_owner_takes_back_an_unconfirmed_account(self):
        """
        SECURITY: someone signed up with Sita's address and their own
        password. When Sita signs in with Google, that password and its
        sessions stop working and the account is confirmed.
        """
        self.user.set_password(PASSWORD)
        self.user.save()
        tokens = self.client.post(
            reverse("token_obtain_pair"),
            {"email": "sita@example.com", "password": PASSWORD},
        ).data
        claims = {"email": "sita@example.com", "email_verified": True}
        self.assertEqual(user_from_google(claims, None), self.user)
        self.user.refresh_from_db()
        self.assertTrue(self.user.email_verified)
        self.assertFalse(self.user.has_usable_password())
        response = self.client.post(
            reverse("token_refresh"), {"refresh": tokens["refresh"]}
        )
        self.assertEqual(response.status_code, 401)

    def test_unverified_studio_cannot_invite_creators(self):
        """A team invitation reaches another person, so it needs a confirmed email."""
        self.user.role = User.Role.CREATOR
        self.user.save()
        CreatorProfile.objects.create(
            user=self.user, kind=CreatorProfile.Kind.STUDIO, business_name="Frames"
        )
        other = User.objects.create_user("ram@example.com", role=User.Role.CREATOR)
        profile = make_listed(CreatorProfile.objects.create(user=other))
        self.client.force_authenticate(self.user)
        response = self.client.post(
            reverse("my-team-list"), {"creator": profile.pk, "role": "photographer"}
        )
        self.assertEqual(response.status_code, 403)

    def test_sign_ups_per_ip_are_limited(self):
        """Each sign-up sends an email, so an hourly cap protects inboxes."""
        cache.clear()
        with mock.patch.object(
            SignUpEmailThrottle, "THROTTLE_RATES", {"signup": "2/h"}
        ):
            for n in range(2):
                response = self.client.post(
                    reverse("register"),
                    {"email": f"new{n}@example.com", "password": PASSWORD},
                )
                self.assertEqual(response.status_code, 201)
            response = self.client.post(
                reverse("register"), {"email": "new9@example.com", "password": PASSWORD}
            )
            self.assertEqual(response.status_code, 429)

    def test_emails_contain_no_sign_up_text(self):
        """SECURITY: names typed at sign-up never appear in our emails."""
        self.client.post(
            reverse("register"),
            {
                "email": "v@example.com",
                "password": PASSWORD,
                "first_name": "Click evil.example now",
            },
        )
        self.assertNotIn("evil.example", mail.outbox[-1].body)


class PasswordResetTests(APITestCase):
    """Forgot password: email a link, set a new password, sign out everywhere."""

    def setUp(self):
        """A signed-up user with an app refresh token."""
        cache.clear()
        self.user = User.objects.create_user(
            "ram@example.com", PASSWORD, email_verified=False
        )
        response = self.client.post(
            reverse("token_obtain_pair"),
            {"email": "ram@example.com", "password": PASSWORD},
        )
        self.refresh = response.data["refresh"]

    def ask(self, email):
        """Ask for a reset link."""
        return self.client.post(reverse("password-reset"), {"email": email})

    def set_password(self, uid, token, password=NEW_PASSWORD):
        """Open the reset link and choose a password."""
        return self.client.post(
            reverse("password-reset-confirm"),
            {"uid": uid, "token": token, "password": password},
        )

    def test_same_reply_for_known_and_unknown_emails(self):
        """SECURITY: the reply doesn't reveal whether an account exists."""
        known = self.ask("RAM@example.com")
        unknown = self.ask("nobody@example.com")
        self.assertEqual(known.status_code, 200)
        self.assertEqual(known.data, unknown.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.ask("").status_code, 400)

    def test_reset_changes_password_once_and_signs_out_everywhere(self):
        """The new password works, the old one and old sessions don't."""
        self.ask("ram@example.com")
        path, uid, token = link_parts(mail.outbox[0])
        self.assertEqual(path, "/reset-password")
        self.assertEqual(self.set_password(uid, token).status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))
        self.assertTrue(self.user.email_verified)  # The link proved the email.
        refresh = self.client.post(reverse("token_refresh"), {"refresh": self.refresh})
        self.assertEqual(refresh.status_code, 401)
        self.assertEqual(
            self.set_password(uid, token, "Third-Pass-2026!").status_code, 400
        )

    def test_weak_password_and_bad_link_are_refused(self):
        """Sign-up's password rules apply; tampered links fail."""
        self.ask("ram@example.com")
        _, uid, token = link_parts(mail.outbox[0])
        response = self.set_password(uid, token, "12345678")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)
        self.assertEqual(self.set_password(uid, "1-abc").status_code, 400)
        self.assertEqual(self.set_password("", token).status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(PASSWORD))

    def test_inactive_accounts_get_no_email(self):
        """Deactivated (banned) accounts can't reset their way back in."""
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.ask("ram@example.com").status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

    def test_requests_are_rate_limited(self):
        """A few reset emails an hour per address, so inboxes can't be flooded."""
        with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", {"email": "2/h"}):
            self.ask("ram@example.com")
            self.ask("ram@example.com")
            self.assertEqual(self.ask("ram@example.com").status_code, 429)
