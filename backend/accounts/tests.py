"""
Tests for accounts: the user model, sign-up, login, `/me/` and role checks.

Run inside Docker:
    docker compose run --rm backend python manage.py test
"""

from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIRequestFactory, APITestCase

from .models import User
from .permissions import IsClient, IsCreator, IsPlatformAdmin

STRONG_PASSWORD = "Kathmandu-Lens-2026"


class UserModelTests(TestCase):
    """The custom user model and its manager."""

    def test_create_user_defaults_to_client(self):
        """A user created without a role is a Client, not staff."""
        user = User.objects.create_user("ram@example.com", STRONG_PASSWORD)
        self.assertEqual(user.role, User.Role.CLIENT)
        self.assertTrue(user.is_client)
        self.assertFalse(user.is_staff)
        self.assertTrue(user.check_password(STRONG_PASSWORD))

    def test_email_is_lower_cased(self):
        """Emails differing only in case map to one account."""
        user = User.objects.create_user("  Sita@Example.COM ", STRONG_PASSWORD)
        self.assertEqual(user.email, "sita@example.com")

    def test_create_user_requires_email(self):
        """An empty email is rejected."""
        with self.assertRaises(ValueError):
            User.objects.create_user("", STRONG_PASSWORD)

    def test_superuser_gets_admin_role(self):
        """createsuperuser accounts are platform Admins."""
        admin = User.objects.create_superuser("admin@example.com", STRONG_PASSWORD)
        self.assertEqual(admin.role, User.Role.ADMIN)
        self.assertTrue(admin.is_platform_admin)
        self.assertTrue(admin.is_staff and admin.is_superuser)


class RegisterTests(APITestCase):
    """POST /api/v1/auth/register/."""

    url = reverse("register")

    def payload(self, **overrides) -> dict:
        """Build a valid sign-up body, with optional field overrides."""
        data = {
            "email": "hari@example.com",
            "password": STRONG_PASSWORD,
            "first_name": "Hari",
            "last_name": "Thapa",
            "role": "creator",
        }
        data.update(overrides)
        return data

    def test_register_creator_returns_user_and_tokens(self):
        """A valid sign-up creates the account and signs the user in."""
        response = self.client.post(self.url, self.payload())
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["user"]["role"], "creator")
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertNotIn("password", response.data["user"])
        self.assertTrue(User.objects.get(email="hari@example.com").is_creator)

    def test_register_defaults_to_client(self):
        """Leaving out the role gives a Client account."""
        data = self.payload()
        del data["role"]
        response = self.client.post(self.url, data)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["user"]["role"], "client")

    def test_cannot_self_register_as_admin(self):
        """SECURITY: the public sign-up never grants the Admin role."""
        response = self.client.post(self.url, self.payload(role="admin"))
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(email="hari@example.com").exists())

    def test_duplicate_email_rejected_case_insensitively(self):
        """A second account with the same email in other casing is refused."""
        User.objects.create_user("hari@example.com", STRONG_PASSWORD)
        response = self.client.post(self.url, self.payload(email="HARI@example.com"))
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_weak_password_rejected(self):
        """Django's password rules apply to sign-up."""
        response = self.client.post(self.url, self.payload(password="12345678"))
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)


class LoginAndMeTests(APITestCase):
    """POST /api/v1/auth/token/ and GET/PATCH /api/v1/auth/me/."""

    def setUp(self):
        """Create one Client to log in as."""
        self.user = User.objects.create_user(
            "gita@example.com", STRONG_PASSWORD, first_name="Gita"
        )

    def login(self) -> str:
        """Log in and return the access token."""
        response = self.client.post(
            reverse("token_obtain_pair"),
            {"email": "gita@example.com", "password": STRONG_PASSWORD},
        )
        self.assertEqual(response.status_code, 200)
        return response.data["access"]

    def test_login_with_wrong_password_fails(self):
        """A wrong password gets no tokens."""
        response = self.client.post(
            reverse("token_obtain_pair"),
            {"email": "gita@example.com", "password": "wrong-password"},
        )
        self.assertEqual(response.status_code, 401)

    def test_refresh_returns_new_access_token(self):
        """A refresh token can be swapped for a new access token."""
        response = self.client.post(
            reverse("token_obtain_pair"),
            {"email": "gita@example.com", "password": STRONG_PASSWORD},
        )
        refresh = self.client.post(
            reverse("token_refresh"), {"refresh": response.data["refresh"]}
        )
        self.assertEqual(refresh.status_code, 200)
        self.assertIn("access", refresh.data)

    def test_me_requires_authentication(self):
        """Anonymous requests to /me/ are refused."""
        response = self.client.get(reverse("me"))
        self.assertEqual(response.status_code, 401)

    def test_me_returns_own_account(self):
        """A signed-in user sees their own details."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.login()}")
        response = self.client.get(reverse("me"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["email"], "gita@example.com")
        self.assertEqual(response.data["role"], "client")

    def test_me_can_edit_name_but_not_role(self):
        """SECURITY: PATCH /me/ updates names but silently ignores `role`."""
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.login()}")
        response = self.client.patch(
            reverse("me"), {"first_name": "Gita Kumari", "role": "admin"}
        )
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Gita Kumari")
        self.assertEqual(self.user.role, User.Role.CLIENT)


class RolePermissionTests(TestCase):
    """The IsClient / IsCreator / IsPlatformAdmin permission classes."""

    def setUp(self):
        """Create one user per role and a request factory."""
        self.factory = APIRequestFactory()
        self.users = {
            role: User.objects.create_user(f"{role}@example.com", role=role)
            for role in User.Role.values
        }

    def allowed(self, permission_class, user) -> bool:
        """Return whether `permission_class` lets `user` through."""
        request = self.factory.get("/")
        request.user = user
        return permission_class().has_permission(request, view=None)

    def test_each_permission_admits_only_its_role(self):
        """Every role check passes for its own role and fails for the others."""
        expected = {
            IsClient: User.Role.CLIENT,
            IsCreator: User.Role.CREATOR,
            IsPlatformAdmin: User.Role.ADMIN,
        }
        for permission_class, allowed_role in expected.items():
            for role, user in self.users.items():
                with self.subTest(permission=permission_class.__name__, role=role):
                    self.assertEqual(
                        self.allowed(permission_class, user), role == allowed_role
                    )
