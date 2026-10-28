"""
Tests for cookie sign-in with CSRF protection (D-029) and Google Sign-In
(D-030). Google is never called: the token check is replaced by a fake.

Run inside Docker:
    docker compose exec backend python manage.py test
"""

from unittest import mock

from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APIClient, APITestCase

from creators.models import CreatorProfile

from .authentication import ACCESS_COOKIE, REFRESH_COOKIE
from .models import User

PASSWORD = "Kathmandu-Lens-2026"
ORIGIN = "http://localhost:3000"


class CookieAuthTests(APITestCase):
    """login/, refresh/, logout/ and cookie-authenticated requests."""

    def setUp(self):
        """A user and a browser-like client that enforces CSRF."""
        self.user = User.objects.create_user("gita@example.com", PASSWORD)
        self.browser = APIClient(enforce_csrf_checks=True, HTTP_ORIGIN=ORIGIN)

    def csrf_token(self) -> str:
        """Fetch the CSRF cookie like the website does on load."""
        self.browser.get(reverse("csrf"))
        return self.browser.cookies["csrftoken"].value

    def login(self):
        """Log in with a CSRF token; returns the response."""
        return self.browser.post(
            reverse("login"),
            {"email": "Gita@Example.com", "password": PASSWORD},
            HTTP_X_CSRFTOKEN=self.csrf_token(),
        )

    def test_login_sets_httponly_cookies(self):
        """Tokens arrive as httpOnly cookies the page's JavaScript can't read."""
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.cookies[ACCESS_COOKIE]["httponly"])
        self.assertTrue(response.cookies[REFRESH_COOKIE]["httponly"])
        self.assertEqual(response.cookies[REFRESH_COOKIE]["path"], "/api/v1/auth/")
        self.assertEqual(
            self.browser.get(reverse("me")).data["email"], "gita@example.com"
        )

    def test_login_without_csrf_token_is_refused(self):
        """SECURITY: a browser login without the CSRF header gets 403."""
        self.csrf_token()
        response = self.browser.post(
            reverse("login"), {"email": "gita@example.com", "password": PASSWORD}
        )
        self.assertEqual(response.status_code, 403)

    def test_cookie_writes_need_csrf(self):
        """SECURITY: a cookie-authenticated PATCH without CSRF is refused."""
        self.login()
        refused = self.browser.patch(reverse("me"), {"first_name": "X"})
        self.assertEqual(refused.status_code, 403)
        allowed = self.browser.patch(
            reverse("me"),
            {"first_name": "Gita"},
            HTTP_X_CSRFTOKEN=self.browser.cookies["csrftoken"].value,
        )
        self.assertEqual(allowed.status_code, 200)

    def test_wrong_password(self):
        """Wrong password gets 401 and no cookies."""
        response = self.browser.post(
            reverse("login"),
            {"email": "gita@example.com", "password": "nope"},
            HTTP_X_CSRFTOKEN=self.csrf_token(),
        )
        self.assertEqual(response.status_code, 401)
        self.assertNotIn(ACCESS_COOKIE, response.cookies)

    def test_refresh_and_logout(self):
        """Refresh issues a new access cookie; logout clears both."""
        self.login()
        token = self.browser.cookies["csrftoken"].value
        refreshed = self.browser.post(reverse("refresh"), HTTP_X_CSRFTOKEN=token)
        self.assertEqual(refreshed.status_code, 204)
        self.assertIn(ACCESS_COOKIE, refreshed.cookies)
        out = self.browser.post(reverse("logout"), HTTP_X_CSRFTOKEN=token)
        self.assertEqual(out.cookies[ACCESS_COOKIE].value, "")
        self.assertEqual(self.browser.get(reverse("me")).status_code, 401)

    def test_apps_still_use_bearer_tokens(self):
        """Apps without cookies use token/ and the Authorization header."""
        app = APIClient()
        tokens = app.post(
            reverse("token_obtain_pair"),
            {"email": "gita@example.com", "password": PASSWORD},
        ).data
        app.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(app.patch(reverse("me"), {"first_name": "G"}).status_code, 200)


GOOGLE_CLAIMS = {
    "email": "newperson@gmail.com",
    "email_verified": True,
    "given_name": "Ram",
    "family_name": "Bhandari",
}


@override_settings(GOOGLE_CLIENT_ID="test-client.apps.googleusercontent.com")
@mock.patch("accounts.google.verify_google_token", return_value=GOOGLE_CLAIMS)
class GoogleSignInTests(APITestCase):
    """POST /api/v1/auth/google/."""

    url = reverse("google")

    def test_new_person_must_choose_a_role(self, verify):
        """First sign-in without a role asks for one and creates nothing."""
        response = self.client.post(self.url, {"credential": "x"})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["code"], "role_required")
        self.assertFalse(User.objects.filter(email="newperson@gmail.com").exists())

    def test_sign_up_as_client_then_sign_in_again(self, verify):
        """Creates a client with Google's name, then signs the same person in."""
        created = self.client.post(self.url, {"credential": "x", "role": "client"})
        self.assertEqual(created.status_code, 201)
        user = User.objects.get(email="newperson@gmail.com")
        self.assertEqual((user.first_name, user.role), ("Ram", "client"))
        self.assertFalse(user.has_usable_password())
        again = self.client.post(self.url, {"credential": "x"})
        self.assertEqual(again.status_code, 200)

    def test_sign_up_as_studio(self, verify):
        """A studio gets a creator account with a studio profile."""
        response = self.client.post(
            self.url, {"credential": "x", "role": "studio", "business_name": "Lens Lab"}
        )
        self.assertEqual(response.status_code, 201)
        profile = CreatorProfile.objects.get(user__email="newperson@gmail.com")
        self.assertEqual((profile.kind, profile.business_name), ("studio", "Lens Lab"))

    def test_cannot_sign_up_as_admin(self, verify):
        """SECURITY: "admin" is not an allowed role."""
        response = self.client.post(self.url, {"credential": "x", "role": "admin"})
        self.assertEqual(response.data["code"], "role_required")

    def test_existing_email_signs_in(self, verify):
        """An existing account with that email is signed in, not duplicated."""
        User.objects.create_user("newperson@gmail.com", PASSWORD, role="creator")
        response = self.client.post(self.url, {"credential": "x"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["role"], "creator")

    @override_settings(GOOGLE_CLIENT_ID="")
    def test_switched_off_without_client_id(self, verify):
        """No client ID configured: 503, Google is never called."""
        self.assertEqual(
            self.client.post(self.url, {"credential": "x"}).status_code, 503
        )
        verify.assert_not_called()
