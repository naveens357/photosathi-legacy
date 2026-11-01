"""
WebSocket consumer for live chat (D-019).

Connect to `ws://<host>/ws/chat/<conversation id>/?token=<JWT access>`.
Send `{"body": "..."}`; every open tab in that conversation receives
`{"type": "message", "message": {...}}`.
"""

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from rest_framework.exceptions import ValidationError

from accounts.sessions import SessionSocketMixin

from .models import Conversation
from .services import group_name, message_payload, save_message


class ChatConsumer(SessionSocketMixin, AsyncJsonWebsocketConsumer):
    """
    One open chat window. Joins the conversation's group on
    connect, and closes when the sign-in that opened it ends or expires
    (D-059).
    """

    async def connect(self) -> None:
        """
        Accept the socket only for a signed-in participant.

        SECURITY: the JWT middleware has already set `user`; anyone who is
        not one of the two people in the conversation is refused, so
        nobody can listen in on someone else's chat.
        """
        self.user = self.scope.get("user")
        self.conversation_id = int(self.scope["url_route"]["kwargs"]["conversation_id"])
        self.conversation = await self._get_conversation()
        if (
            self.user is None
            or not self.user.is_authenticated
            or self.conversation is None
            or not self.conversation.has_participant(self.user)
        ):
            await self.close(code=4403)
            return
        self.group = group_name(self.conversation_id)
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()
        await self.watch_session()

    async def disconnect(self, code: int) -> None:
        """Leave the groups when the tab closes."""
        if hasattr(self, "group"):
            await self.channel_layer.group_discard(self.group, self.channel_name)
        await self.unwatch_session()

    async def receive_json(self, content: dict, **kwargs) -> None:
        """
        Save an incoming message and broadcast it to the conversation.

        Invalid messages get an `error` reply to the sender only.
        """
        try:
            payload = await self._save(content.get("body", ""))
        except ValidationError as error:
            await self.send_json({"type": "error", "errors": error.detail})
            return
        await self.channel_layer.group_send(
            self.group, {"type": "chat.message", "message": payload}
        )

    async def chat_message(self, event: dict) -> None:
        """Forward a group broadcast to this browser tab."""
        await self.send_json({"type": "message", "message": event["message"]})

    @database_sync_to_async
    def _get_conversation(self) -> Conversation | None:
        """Load the conversation, or None if the id doesn't exist."""
        return Conversation.objects.filter(pk=self.conversation_id).first()

    @database_sync_to_async
    def _save(self, body: str) -> dict:
        """Save through the shared rules in services.py."""
        return message_payload(save_message(self.conversation, self.user, body))
