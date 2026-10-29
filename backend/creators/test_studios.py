"""
Tests for studios: the studio profile type, team invitations and listing
(D-025).

Run inside Docker:
    docker compose exec backend python manage.py test
"""

from django.urls import reverse
from rest_framework.test import APITestCase

from accounts.models import User

from .models import CreatorProfile, StudioMember
from .testing import make_listed


def make_profile(email: str, kind: str = "individual", **fields) -> CreatorProfile:
    """Create a creator account with a profile of the given kind."""
    user = User.objects.create_user(email, role=User.Role.CREATOR, first_name="Test")
    return make_listed(CreatorProfile.objects.create(user=user, kind=kind, **fields))


class StudioProfileTests(APITestCase):
    """Studio business name, flags and search filter."""

    def setUp(self):
        """One studio and one individual creator."""
        self.studio = make_profile(
            "studio@example.com", kind="studio", business_name="Himalayan Frames"
        )
        self.person = make_profile("person@example.com")

    def test_studio_shows_business_name_and_flags(self):
        """Display name is the business name; /me/ reports the creator kind."""
        response = self.client.get(reverse("creator-detail", args=[self.studio.pk]))
        self.assertEqual(response.data["display_name"], "Himalayan Frames")
        self.assertEqual(response.data["kind"], "studio")
        self.client.force_authenticate(self.studio.user)
        me = self.client.get(reverse("me"))
        self.assertEqual(me.data["creator_kind"], "studio")
        self.assertTrue(self.studio.user.is_studio and self.studio.user.can_hire)
        self.assertFalse(self.person.user.can_hire)

    def test_search_by_kind_and_business_name(self):
        """`kind=studio` and text search on the business name both work."""
        ids = lambda **p: {  # noqa: E731 - tiny local helper
            r["id"] for r in self.client.get(reverse("creator-list"), p).data["results"]
        }
        self.assertEqual(ids(kind="studio"), {self.studio.pk})
        self.assertEqual(ids(kind="individual"), {self.person.pk})
        self.assertEqual(ids(q="Himalayan"), {self.studio.pk})


class StudioTeamTests(APITestCase):
    """/creators/me/team/ and /creators/me/invitations/."""

    def setUp(self):
        """A signed-in studio and a creator it can invite."""
        self.studio = make_profile(
            "studio@example.com", kind="studio", business_name="HF"
        )
        self.person = make_profile("anil@example.com")
        self.client.force_authenticate(self.studio.user)

    def invite(self, **data):
        """The studio adds a team member."""
        return self.client.post(reverse("my-team-list"), data)

    def public_team(self) -> list:
        """The team as shown on the studio's public profile."""
        self.client.force_authenticate(None)
        return self.client.get(reverse("creator-detail", args=[self.studio.pk])).data[
            "team"
        ]

    def test_invited_creator_appears_only_after_accepting(self):
        """Trust: an invitation is hidden until the creator accepts."""
        response = self.invite(creator=self.person.pk, role="photographer")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "invited")
        self.assertEqual(self.public_team(), [])

        self.client.force_authenticate(self.person.user)
        invitations = self.client.get(reverse("my-invitation-list")).data
        self.assertEqual(invitations[0]["studio_name"], "HF")
        accept = reverse("my-invitation-accept", args=[invitations[0]["id"]])
        self.assertEqual(self.client.post(accept).data["status"], "active")

        team = self.public_team()
        self.assertEqual(len(team), 1)
        self.assertTrue(team[0]["on_photosathi"])
        person = self.client.get(reverse("creator-detail", args=[self.person.pk])).data
        self.assertEqual(person["studios"][0]["name"], "HF")

    def test_declined_invitation_stays_hidden(self):
        """A creator who declines never appears on the studio."""
        member_id = self.invite(creator=self.person.pk, role="photographer").data["id"]
        self.client.force_authenticate(self.person.user)
        self.client.post(reverse("my-invitation-decline", args=[member_id]))
        self.assertEqual(self.public_team(), [])

    def test_external_member_is_listed_with_link(self):
        """Someone not on PhotoSathi is listed by name and link straight away."""
        response = self.invite(
            name="Sabin Lama",
            role="cinematographer",
            link="https://instagram.com/sabin",
        )
        self.assertEqual(response.data["status"], "listed")
        team = self.public_team()
        self.assertFalse(team[0]["on_photosathi"])
        self.assertEqual(team[0]["display_name"], "Sabin Lama")

    def test_invalid_team_entries(self):
        """Both/neither identity, duplicates, and inviting a studio are refused."""
        self.assertEqual(self.invite(role="editor").status_code, 400)
        both = self.invite(creator=self.person.pk, name="X", role="editor")
        self.assertEqual(both.status_code, 400)
        self.invite(creator=self.person.pk, role="photographer")
        again = self.invite(creator=self.person.pk, role="editor")
        self.assertEqual(again.status_code, 400)
        other_studio = make_profile("s2@example.com", kind="studio")
        self.assertEqual(
            self.invite(creator=other_studio.pk, role="editor").status_code, 400
        )

    def test_only_studios_manage_teams(self):
        """SECURITY: individual creators and clients get 403."""
        self.client.force_authenticate(self.person.user)
        self.assertEqual(self.client.get(reverse("my-team-list")).status_code, 403)

    def test_studio_cannot_answer_invitations_for_others(self):
        """SECURITY: only the invited creator can accept."""
        member_id = self.invite(creator=self.person.pk, role="photographer").data["id"]
        stranger = make_profile("x@example.com")
        self.client.force_authenticate(stranger.user)
        response = self.client.post(reverse("my-invitation-accept", args=[member_id]))
        self.assertEqual(response.status_code, 404)
        self.assertEqual(
            StudioMember.objects.get(pk=member_id).status, StudioMember.Status.INVITED
        )
