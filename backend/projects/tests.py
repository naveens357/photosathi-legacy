"""
Tests for projects, hiring into them and the group chat (D-044), and for
the content creator and editor services (D-043).

Run inside Docker:
    docker compose run --rm backend python manage.py test projects
"""

from datetime import timedelta

from channels.db import database_sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import User
from bookings.models import Booking
from chat.middleware import JWTAuthMiddleware
from creators.models import CreatorProfile
from creators.testing import make_listed

from .models import Project, ProjectMessage
from .routing import websocket_urlpatterns

IN_MEMORY_LAYER = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
# Built without the origin check, as in chat/tests.py, so the result
# doesn't depend on the machine's ALLOWED_HOSTS.
application = JWTAuthMiddleware(URLRouter(websocket_urlpatterns))


def creator(email: str, **fields) -> CreatorProfile:
    """A creator account with a profile."""
    user = User.objects.create_user(email, role=User.Role.CREATOR)
    return make_listed(CreatorProfile.objects.create(user=user, **fields))


class ProjectFlowTests(APITestCase):
    """Create a project, hire into it, and plan in the group chat."""

    def setUp(self):
        """A café owner (client), an influencer, an editor and a stranger."""
        self.owner = User.objects.create_user("cafe@example.com")
        self.influencer = creator("asha@example.com", offers_content=True)
        self.editor = creator("bimal@example.com", offers_editing=True)
        self.stranger = User.objects.create_user("x@example.com")
        self.day = timezone.localdate() + timedelta(days=20)

    def create_project(self, **extra):
        """The owner starts a project; returns its id."""
        self.client.force_authenticate(self.owner)
        data = {"title": "Café launch reel", "brief": "30-second reel", **extra}
        response = self.client.post(reverse("project-list"), data)
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["id"]

    def hire(self, project_id, profile, role, user=None):
        """`user` (default: owner) asks `profile` to join the project."""
        self.client.force_authenticate(user or self.owner)
        return self.client.post(
            reverse("booking-list"),
            {
                "creator": profile.pk,
                "project": project_id,
                "project_role": role,
                "event_date": self.day.isoformat(),
                "event_district": "Kathmandu",
                "event_location": "Jhamsikhel",
                "offered_price_npr": 15000,
            },
        )

    def accept(self, booking_id, profile):
        """The creator accepts the request."""
        self.client.force_authenticate(profile.user)
        return self.client.post(reverse("booking-accept", args=[booking_id]))

    def test_only_hirers_start_projects(self):
        """Clients and studios can; a freelancer can't."""
        self.client.force_authenticate(self.influencer.user)
        response = self.client.post(reverse("project-list"), {"title": "Mine"})
        self.assertEqual(response.status_code, 403)
        self.create_project()

    def test_hiring_needs_a_role_and_your_own_project(self):
        """No role is refused; someone else's project is refused."""
        project_id = self.create_project()
        self.client.force_authenticate(self.owner)
        response = self.hire(project_id, self.influencer, "")
        self.assertEqual(response.status_code, 400)
        self.assertIn("project_role", response.data)
        other = User.objects.create_user("other@example.com")
        response = self.hire(project_id, self.influencer, "content", user=other)
        self.assertEqual(response.status_code, 400)
        self.assertIn("project", response.data)

    def test_invitee_reads_brief_member_joins_chat(self):
        """Requested: brief yes, chat no. Confirmed: chat yes."""
        project_id = self.create_project()
        booking_id = self.hire(project_id, self.influencer, "content").data["id"]
        detail = reverse("project-detail", args=[project_id])
        chat = reverse("project-messages", args=[project_id])

        self.client.force_authenticate(self.influencer.user)
        response = self.client.get(detail)
        self.assertEqual(response.data["my_role"], "invited")
        self.assertEqual(response.data["brief"], "30-second reel")
        self.assertEqual(self.client.get(chat).status_code, 403)

        self.accept(booking_id, self.influencer)
        self.client.force_authenticate(self.influencer.user)
        self.assertEqual(self.client.get(detail).data["my_role"], "member")
        response = self.client.post(chat, {"body": "I can shoot at 4 pm."})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["sender_name"], self.influencer.display_name)

    def test_strangers_see_nothing(self):
        """SECURITY: outsiders get 404 on the project and its chat."""
        project_id = self.create_project()
        self.client.force_authenticate(self.stranger)
        self.assertEqual(
            self.client.get(reverse("project-detail", args=[project_id])).status_code,
            404,
        )
        self.assertEqual(
            self.client.get(reverse("project-messages", args=[project_id])).status_code,
            404,
        )

    def test_team_hides_prices_and_other_bookings(self):
        """SECURITY: the team shows names and roles, never prices."""
        project_id = self.create_project()
        first = self.hire(project_id, self.influencer, "content").data["id"]
        second = self.hire(project_id, self.editor, "editor").data["id"]
        self.accept(first, self.influencer)
        self.accept(second, self.editor)
        self.client.force_authenticate(self.editor.user)
        team = self.client.get(reverse("project-detail", args=[project_id])).data[
            "team"
        ]
        self.assertEqual({m["project_role"] for m in team}, {"content", "editor"})
        self.assertNotIn("15000", str(team))
        self.assertTrue(all(m["booking_id"] is None for m in team))
        self.client.force_authenticate(self.owner)
        team = self.client.get(reverse("project-detail", args=[project_id])).data[
            "team"
        ]
        self.assertEqual({m["booking_id"] for m in team}, {first, second})

    def test_unread_counts(self):
        """Messages from others count until the chat is opened."""
        project_id = self.create_project()
        booking_id = self.hire(project_id, self.influencer, "content").data["id"]
        self.accept(booking_id, self.influencer)
        chat = reverse("project-messages", args=[project_id])
        self.client.force_authenticate(self.influencer.user)
        self.client.post(chat, {"body": "One"})
        self.client.post(chat, {"body": "Two"})
        self.client.force_authenticate(self.owner)
        listed = self.client.get(reverse("project-list")).data[0]
        self.assertEqual(listed["unread_count"], 2)
        self.assertEqual(listed["last_message"]["body"], "Two")
        self.client.get(chat)
        self.assertEqual(
            self.client.get(reverse("project-list")).data[0]["unread_count"], 0
        )

    def test_only_owner_edits_and_closes(self):
        """Members can't edit or cancel; cancelled projects take no messages."""
        project_id = self.create_project()
        booking_id = self.hire(project_id, self.influencer, "content").data["id"]
        self.accept(booking_id, self.influencer)
        self.client.force_authenticate(self.influencer.user)
        detail = reverse("project-detail", args=[project_id])
        self.assertEqual(self.client.patch(detail, {"title": "x"}).status_code, 403)
        cancel = reverse("project-cancel", args=[project_id])
        self.assertEqual(self.client.post(cancel).status_code, 403)

        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.post(cancel).data["status"], "cancelled")
        response = self.client.post(
            reverse("project-messages", args=[project_id]), {"body": "hi"}
        )
        self.assertEqual(response.status_code, 400)
        # A closed project can't take new hires either.
        self.assertEqual(self.hire(project_id, self.editor, "editor").status_code, 400)

    def test_booking_shows_its_project(self):
        """The hire's booking names the project and role."""
        project_id = self.create_project()
        booking_id = self.hire(project_id, self.influencer, "content").data["id"]
        self.client.force_authenticate(self.influencer.user)
        data = self.client.get(reverse("booking-detail", args=[booking_id])).data
        self.assertEqual(data["project_title"], "Café launch reel")
        self.assertEqual(data["project_role"], "content")

    def test_past_shoot_date_refused(self):
        """A new project can't be set in the past."""
        self.client.force_authenticate(self.owner)
        yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()
        response = self.client.post(
            reverse("project-list"), {"title": "Late", "shoot_date": yesterday}
        )
        self.assertEqual(response.status_code, 400)


class CreatorServiceTests(APITestCase):
    """Content creator / influencer and editing services (D-043)."""

    def setUp(self):
        """An influencer, an editor and a photographer."""
        self.influencer = creator(
            "asha@example.com", offers_photo=False, offers_content=True
        )
        self.editor = creator(
            "bimal@example.com", offers_photo=False, offers_editing=True
        )
        self.photographer = creator("ram@example.com")

    def ids(self, service: str) -> set[int]:
        """Creator ids returned for a service filter."""
        response = self.client.get(reverse("creator-list"), {"service": service})
        return {row["id"] for row in response.data["results"]}

    def test_search_by_service(self):
        """`content` and `editing` filters find the right people."""
        self.assertEqual(self.ids("content"), {self.influencer.pk})
        self.assertEqual(self.ids("editing"), {self.editor.pk})

    def test_social_links_must_match_the_site(self):
        """An Instagram field only takes instagram.com links."""
        self.client.force_authenticate(self.influencer.user)
        url = reverse("creator-me")
        bad = self.client.patch(url, {"instagram_url": "https://evil.example.com/a"})
        self.assertEqual(bad.status_code, 400)
        good = self.client.patch(
            url,
            {
                "instagram_url": "https://www.instagram.com/asha",
                "youtube_url": "https://youtu.be/abc",
                "followers": 12000,
            },
        )
        self.assertEqual(good.status_code, 200, good.data)
        self.assertEqual(good.data["followers"], 12000)

    def test_at_least_one_service(self):
        """Switching everything off is refused."""
        self.client.force_authenticate(self.influencer.user)
        response = self.client.patch(
            reverse("creator-me"), {"offers_content": False}, format="json"
        )
        self.assertEqual(response.status_code, 400)


@override_settings(CHANNEL_LAYERS=IN_MEMORY_LAYER)
class ProjectSocketTests(TransactionTestCase):
    """The live group chat at /ws/projects/<id>/."""

    def setUp(self):
        """A project with one confirmed member and one invitee."""
        self.owner = User.objects.create_user("cafe@example.com")
        self.member = creator("asha@example.com")
        self.invitee = creator("bimal@example.com")
        self.project = Project.objects.create(owner=self.owner, title="Reel")
        day = timezone.localdate() + timedelta(days=10)
        for profile, status in (
            (self.member, Booking.Status.CONFIRMED),
            (self.invitee, Booking.Status.REQUESTED),
        ):
            Booking.objects.create(
                client=self.owner,
                creator=profile,
                project=self.project,
                project_role="content",
                event_date=day,
                event_district="Kathmandu",
                event_location="Café",
                offered_price_npr=1000,
                status=status,
            )

    def socket(self, user):
        """A test socket signed in as `user`."""
        path = f"/ws/projects/{self.project.pk}/?token={AccessToken.for_user(user)}"
        return WebsocketCommunicator(application, path)

    async def test_message_reaches_the_team(self):
        """The owner's message arrives on the member's socket."""
        owner = self.socket(self.owner)
        member = self.socket(self.member.user)
        self.assertTrue((await owner.connect())[0])
        self.assertTrue((await member.connect())[0])
        await owner.send_json_to({"body": "Shoot moved to 5 pm"})
        received = await member.receive_json_from(timeout=3)
        self.assertEqual(received["message"]["body"], "Shoot moved to 5 pm")
        self.assertEqual(await ProjectMessage.objects.acount(), 1)
        await owner.disconnect()
        await member.disconnect()

    async def test_invitees_and_strangers_are_refused(self):
        """SECURITY: only the owner and hired members can connect."""
        stranger = await database_sync_to_async(User.objects.create_user)(
            "x@example.com"
        )
        for user in (self.invitee.user, stranger):
            connected, _ = await self.socket(user).connect()
            self.assertFalse(connected)
