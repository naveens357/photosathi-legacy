"""
WebSocket consumer for project group chats (D-044).

Connect to `ws://<host>/ws/projects/<project id>/` (cookie or
`?token=` sign-in, as for 1-to-1 chat, D-019). Send `{"body": "..."}`;
every open tab of every member receives
`{"type": "message", "message": {...}}`.
"""

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from rest_framework.exceptions import ValidationError

from accounts.sessions import SessionSocketMixin

from .models import Project
from .services import can_chat, group_name, message_payload, save_project_message


class ProjectChatConsumer(SessionSocketMixin, AsyncJsonWebsocketConsumer):
    """
    One open project chat. Joins the project's group on
    connect, and closes when the sign-in that opened it ends or expires
    (D-059).
    """

    async def connect(self) -> None:
        """
        Accept only the owner and hired members.

        SECURITY: invitees and strangers are refused, so nobody outside
        the team can read the plans.
        """
        self.user = self.scope.get("user")
        self.project_id = int(self.scope["url_route"]["kwargs"]["project_id"])
        self.project = await self._load()
        if self.project is None or not await self._allowed():
            await self.close(code=4403)
            return
        self.group = group_name(self.project_id)
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()
        await self.watch_session()

    async def disconnect(self, code: int) -> None:
        """Leave the groups when the tab closes."""
        if hasattr(self, "group"):
            await self.channel_layer.group_discard(self.group, self.channel_name)
        await self.unwatch_session()

    async def receive_json(self, content: dict, **kwargs) -> None:
        """Save and broadcast a message; errors go back to the sender only."""
        try:
            payload = await self._save(content.get("body", ""))
        except ValidationError as error:
            await self.send_json({"type": "error", "errors": error.detail})
            return
        await self.channel_layer.group_send(
            self.group, {"type": "project.message", "message": payload}
        )

    async def project_message(self, event: dict) -> None:
        """Forward a group broadcast to this tab."""
        await self.send_json({"type": "message", "message": event["message"]})

    @database_sync_to_async
    def _load(self) -> Project | None:
        """The project, or None if the id doesn't exist."""
        return Project.objects.filter(pk=self.project_id).first()

    @database_sync_to_async
    def _allowed(self) -> bool:
        """Signed in and part of the team."""
        user = self.user
        return bool(user and user.is_authenticated and can_chat(self.project, user))

    @database_sync_to_async
    def _save(self, body: str) -> dict:
        """Save through the shared rules, re-checking membership each time."""
        if not can_chat(self.project, self.user):
            raise ValidationError({"body": "You're no longer on this project."})
        return message_payload(save_project_message(self.project, self.user, body))
