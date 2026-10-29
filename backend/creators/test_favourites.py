"""
Tests for saved creators (D-038).

Run inside Docker:
    docker compose run --rm backend python manage.py test creators
"""

from django.urls import reverse
from rest_framework.test import APITestCase

from accounts.models import User

from .models import CreatorProfile, Favourite
from .testing import make_listed


class FavouriteTests(APITestCase):
    """Save, list and unsave creators."""

    def setUp(self):
        """A client and two creators, one of them deactivated."""
        self.sita = User.objects.create_user("sita@example.com")
        self.ram = make_listed(
            CreatorProfile.objects.create(
                user=User.objects.create_user("ram@example.com", role=User.Role.CREATOR)
            )
        )
        banned_user = User.objects.create_user(
            "gone@example.com", role=User.Role.CREATOR
        )
        self.banned = CreatorProfile.objects.create(user=banned_user)
        banned_user.is_active = False
        banned_user.save()

    def test_save_list_and_unsave(self):
        """Saving twice keeps one row; ids and list both show it."""
        self.client.force_authenticate(self.sita)
        for _ in range(2):
            response = self.client.post(
                reverse("favourite-list"), {"creator": self.ram.pk}
            )
            self.assertEqual(response.status_code, 201)
        self.assertEqual(Favourite.objects.count(), 1)
        self.assertEqual(self.client.get(reverse("favourite-ids")).data, [self.ram.pk])
        listed = self.client.get(reverse("favourite-list")).data
        self.assertEqual([c["id"] for c in listed], [self.ram.pk])
        response = self.client.delete(reverse("favourite-detail", args=[self.ram.pk]))
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Favourite.objects.exists())

    def test_hidden_creators_and_self_are_refused(self):
        """A deactivated creator can't be saved, and nobody saves themselves."""
        self.client.force_authenticate(self.sita)
        response = self.client.post(
            reverse("favourite-list"), {"creator": self.banned.pk}
        )
        self.assertEqual(response.status_code, 400)
        self.client.force_authenticate(self.ram.user)
        response = self.client.post(reverse("favourite-list"), {"creator": self.ram.pk})
        self.assertEqual(response.status_code, 400)

    def test_banned_creator_drops_off_the_list(self):
        """A creator saved before being deactivated isn't listed any more."""
        Favourite.objects.create(user=self.sita, creator=self.banned)
        self.client.force_authenticate(self.sita)
        self.assertEqual(self.client.get(reverse("favourite-list")).data, [])

    def test_signed_out_is_refused(self):
        """SECURITY: shortlists belong to an account."""
        response = self.client.get(reverse("favourite-list"))
        self.assertEqual(response.status_code, 401)

    def test_lists_are_private(self):
        """SECURITY: one person never sees or removes another's saves."""
        Favourite.objects.create(user=self.sita, creator=self.ram)
        other = User.objects.create_user("bikash@example.com")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(reverse("favourite-ids")).data, [])
        self.client.delete(reverse("favourite-detail", args=[self.ram.pk]))
        self.assertTrue(Favourite.objects.filter(user=self.sita).exists())
