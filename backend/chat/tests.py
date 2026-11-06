"""
Tests for chat: REST inbox and history, and the live WebSocket (D-019).

Run inside Docker:
    docker compose run --rm backend python manage.py test
"""

from channels.db import database_sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.authentication import ACCESS_COOKIE
from accounts.models import User
from creators.models import CreatorProfile

from .middleware import JWTAuthMiddleware
from .models import Conversation, Message
from .routing import websocket_urlpatterns

IN_MEMORY_LAYER = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}

# The socket stack from config/asgi.py without Channels' origin check, which
# reads ALLOWED_HOSTS once at import time and so would make these tests
# depend on the machine's .env (it passed locally but failed in CI).
application = JWTAuthMiddleware(URLRouter(websocket_urlpatterns))


def make_pair():
    """Create a client and a creator (with profile)."""
    client = User.objects.create_user("bina@example.com", first_name="Bina")
    creator = User.objects.create_user("hari@example.com", role="creator")
    profile = CreatorProfile.objects.create(user=creator)
    return client, creator, profile


@override_settings(CHANNEL_LAYERS=IN_MEMORY_LAYER)
class ChatRestTests(APITestCase):
    """REST endpoints for conversations and messages."""

    def setUp(self):
        """A client, a creator and a stranger."""
        self.client_user, self.creator_user, self.profile = make_pair()
        self.stranger = User.objects.create_user("x@example.com")

    def open_conversation(self):
        """The client opens a chat with the creator; returns the id."""
        self.client.force_authenticate(self.client_user)
        response = self.client.post(
            reverse("conversation-list"), {"creator": self.profile.pk}
        )
        return response

    def test_client_opens_one_thread_per_creator(self):
        """Opening twice returns the same conversation."""
        first = self.open_conversation()
        second = self.open_conversation()
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(Conversation.objects.count(), 1)

    def test_creators_cannot_start_chats(self):
        """SECURITY: creators reply but don't cold-message (D-019)."""
        self.client.force_authenticate(self.creator_user)
        response = self.client.post(
            reverse("conversation-list"), {"creator": self.profile.pk}
        )
        self.assertEqual(response.status_code, 403)

    def test_send_read_and_unread_count(self):
        """A message shows as unread for the other side until opened."""
        conversation_id = self.open_conversation().data["id"]
        url = reverse("conversation-messages", args=[conversation_id])
        self.client.post(url, {"body": "Are you free on 12 Mangsir?"})

        self.client.force_authenticate(self.creator_user)
        inbox = self.client.get(reverse("conversation-list")).data
        self.assertEqual(inbox[0]["unread_count"], 1)
        self.assertEqual(inbox[0]["other_party"]["name"], "Bina")
        history = self.client.get(url).data
        self.assertEqual(history[0]["body"], "Are you free on 12 Mangsir?")
        inbox = self.client.get(reverse("conversation-list")).data
        self.assertEqual(inbox[0]["unread_count"], 0)

    def test_empty_message_rejected(self):
        """Blank messages are refused."""
        conversation_id = self.open_conversation().data["id"]
        url = reverse("conversation-messages", args=[conversation_id])
        self.assertEqual(self.client.post(url, {"body": "   "}).status_code, 400)

    def test_inbox_queries_do_not_grow(self):
        """
        D-076: the inbox costs the same number of queries for one chat or
        many (no N+1), and still shows each preview and unread count.
        """
        conversation_id = self.open_conversation().data["id"]
        self.client.post(
            reverse("conversation-messages", args=[conversation_id]), {"body": "Hi"}
        )
        self.client.force_authenticate(self.creator_user)
        with self.assertNumQueries(2):  # Conversations, then blocks.
            first = self.client.get(reverse("conversation-list")).data
        for n in range(3):
            Conversation.objects.create(
                client=User.objects.create_user(f"c{n}@example.com"),
                creator=self.creator_user,
            )
        with self.assertNumQueries(2):
            inbox = self.client.get(reverse("conversation-list")).data
        self.assertEqual(len(inbox), 4)
        chat = next(c for c in inbox if c["id"] == conversation_id)
        self.assertEqual(chat, first[0])
        self.assertEqual(chat["last_message"]["body"], "Hi")
        self.assertEqual(chat["unread_count"], 1)

    def test_stranger_cannot_read(self):
        """SECURITY: outsiders get 404 on someone else's conversation."""
        conversation_id = self.open_conversation().data["id"]
        self.client.force_authenticate(self.stranger)
        url = reverse("conversation-messages", args=[conversation_id])
        self.assertEqual(self.client.get(url).status_code, 404)


@override_settings(CHANNEL_LAYERS=IN_MEMORY_LAYER)
class ChatWebSocketTests(TransactionTestCase):
    """The live socket at /ws/chat/<id>/?token=..."""

    def setUp(self):
        """A conversation between a client and a creator."""
        self.client_user, self.creator_user, _ = make_pair()
        self.conversation = Conversation.objects.create(
            client=self.client_user, creator=self.creator_user
        )

    def communicator(self, user=None):
        """A test socket, signed in as `user` (or anonymous)."""
        path = f"/ws/chat/{self.conversation.pk}/"
        if user is not None:
            path += f"?token={AccessToken.for_user(user)}"
        return WebsocketCommunicator(
            application, path, headers=[(b"origin", b"http://localhost:3000")]
        )

    async def test_message_reaches_the_other_side(self):
        """A message sent by the client arrives on the creator's socket."""
        client_socket = self.communicator(self.client_user)
        creator_socket = self.communicator(self.creator_user)
        self.assertTrue((await client_socket.connect())[0])
        self.assertTrue((await creator_socket.connect())[0])

        await client_socket.send_json_to({"body": "Namaste! Is the date free?"})
        received = await creator_socket.receive_json_from(timeout=3)
        self.assertEqual(received["type"], "message")
        self.assertEqual(received["message"]["body"], "Namaste! Is the date free?")
        self.assertEqual(await Message.objects.acount(), 1)

        await client_socket.disconnect()
        await creator_socket.disconnect()

    async def test_cookie_sign_in_survives_other_cookies(self):
        """
        The website signs sockets in with its cookie, even next to Google
        sign-in's JSON `g_state` cookie (which broke Python's SimpleCookie).
        """
        cookie = (
            'g_state={"i_l":0,"i_ll":1793351670}; csrftoken=abc; '
            f"{ACCESS_COOKIE}={AccessToken.for_user(self.client_user)}"
        )
        socket = WebsocketCommunicator(
            application,
            f"/ws/chat/{self.conversation.pk}/",
            headers=[
                (b"origin", b"http://localhost:3000"),
                (b"cookie", cookie.encode("latin-1")),
            ],
        )
        self.assertTrue((await socket.connect())[0])
        await socket.disconnect()

    async def test_outsiders_are_refused(self):
        """SECURITY: no token, or a non-participant's token, can't connect."""
        stranger = await database_sync_to_async(User.objects.create_user)(
            "x@example.com"
        )
        for user in (None, stranger):
            socket = self.communicator(user)
            connected, _ = await socket.connect()
            self.assertFalse(connected)
