"""
Tests for chat safety (D-059): blocking people, and chat sockets closing
when the sign-in that opened them ends.

Run inside Docker:
    docker compose exec backend python manage.py test chat
"""

import time
from datetime import timedelta

from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase, override_settings
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.emails import reset_tokens
from accounts.models import User
from accounts.sessions import SESSION_ENDED

from .models import Block, Conversation, Message
from .tests import IN_MEMORY_LAYER, application, make_pair


@override_settings(CHANNEL_LAYERS=IN_MEMORY_LAYER)
class BlockTests(APITestCase):
    """Blocking someone stops messages both ways until the blocker undoes it."""

    def setUp(self):
        """A conversation between a client and a creator."""
        self.client_user, self.creator_user, self.profile = make_pair()
        self.conversation = Conversation.objects.create(
            client=self.client_user, creator=self.creator_user
        )
        self.block_url = reverse("conversation-block", args=[self.conversation.pk])
        self.messages_url = reverse(
            "conversation-messages", args=[self.conversation.pk]
        )

    def send(self, user, body="Hello"):
        """Post a message as `user`; returns the response."""
        self.client.force_authenticate(user)
        return self.client.post(self.messages_url, {"body": body})

    def test_block_stops_messages_both_ways(self):
        """After the creator blocks the client, neither can send."""
        self.client.force_authenticate(self.creator_user)
        response = self.client.post(self.block_url)
        self.assertEqual(response.data["blocked"], "by_me")
        self.assertEqual(self.send(self.client_user).status_code, 400)
        self.assertEqual(self.send(self.creator_user).status_code, 400)
        self.assertEqual(Message.objects.count(), 0)

    def test_each_side_sees_who_blocked(self):
        """The blocked person sees "by_them" in their inbox."""
        Block.objects.create(blocker=self.creator_user, blocked=self.client_user)
        self.client.force_authenticate(self.client_user)
        inbox = self.client.get(reverse("conversation-list")).data
        self.assertEqual(inbox[0]["blocked"], "by_them")

    def test_blocked_client_cannot_reopen_chat(self):
        """A blocked client can't start the conversation again."""
        Block.objects.create(blocker=self.creator_user, blocked=self.client_user)
        self.client.force_authenticate(self.client_user)
        response = self.client.post(
            reverse("conversation-list"), {"creator": self.profile.pk}
        )
        self.assertEqual(response.status_code, 403)

    def test_only_the_blocker_can_unblock(self):
        """The blocked person's DELETE does nothing; the blocker's lifts it."""
        Block.objects.create(blocker=self.creator_user, blocked=self.client_user)
        self.client.force_authenticate(self.client_user)
        self.client.delete(self.block_url)
        self.assertTrue(Block.objects.exists())
        self.client.force_authenticate(self.creator_user)
        self.client.delete(self.block_url)
        self.assertFalse(Block.objects.exists())
        self.assertEqual(self.send(self.client_user).status_code, 201)


@override_settings(CHANNEL_LAYERS=IN_MEMORY_LAYER)
class SocketSessionTests(TransactionTestCase):
    """SECURITY: open sockets close when their sign-in ends (D-059)."""

    def setUp(self):
        """A conversation and a signed-in client."""
        self.client_user, self.creator_user, _ = make_pair()
        self.client_user.set_password("Old-Pass-2026!")
        self.client_user.save()
        self.conversation = Conversation.objects.create(
            client=self.client_user, creator=self.creator_user
        )

    def socket(self, token):
        """A test socket signed in with `token`."""
        return WebsocketCommunicator(
            application,
            f"/ws/chat/{self.conversation.pk}/?token={token}",
            headers=[(b"origin", b"http://localhost:3000")],
        )

    async def assert_closed(self, socket):
        """The server closed `socket` with the "sign-in ended" code."""
        output = await socket.receive_output(timeout=3)
        self.assertEqual(output, {"type": "websocket.close", "code": SESSION_ENDED})

    async def test_logout_closes_only_that_devices_socket(self):
        """Logging out on one device leaves another device's chat open."""
        this_device = AccessToken.for_user(self.client_user)
        other_device = AccessToken.for_user(self.client_user)
        mine, theirs = self.socket(this_device), self.socket(other_device)
        self.assertTrue((await mine.connect())[0])
        self.assertTrue((await theirs.connect())[0])

        api = APIClient()
        await sync_to_async(api.post)(
            reverse("logout"), HTTP_AUTHORIZATION=f"Bearer {this_device}"
        )
        await self.assert_closed(mine)
        self.assertTrue(await theirs.receive_nothing(timeout=0.5))
        await theirs.disconnect()

    async def test_password_reset_closes_every_socket(self):
        """A password reset signs the person out of every open chat."""
        sockets = [
            self.socket(AccessToken.for_user(self.client_user)) for _ in range(2)
        ]
        for socket in sockets:
            self.assertTrue((await socket.connect())[0])
        uid, token = await sync_to_async(self.reset_link)()
        await sync_to_async(APIClient().post)(
            reverse("password-reset-confirm"),
            {"uid": uid, "token": token, "password": "New-Pass-2026!"},
        )
        for socket in sockets:
            await self.assert_closed(socket)

    def reset_link(self):
        """The uid and token a reset email would carry."""
        user = User.objects.get(pk=self.client_user.pk)
        return urlsafe_base64_encode(force_bytes(user.pk)), reset_tokens.make_token(
            user
        )

    async def test_socket_closes_when_its_token_expires(self):
        """A socket lives no longer than the access token that opened it."""
        token = AccessToken.for_user(self.client_user)
        token.set_exp(lifetime=timedelta(seconds=1))
        socket = self.socket(token)
        self.assertTrue((await socket.connect())[0])
        started = time.monotonic()
        await self.assert_closed(socket)
        self.assertLess(time.monotonic() - started, 3)
