"""
Ending sign-in sessions everywhere, including open chat sockets (D-059).

Revoking refresh tokens (D-051) stops new access tokens, but a chat
WebSocket checks the access token only when it opens. Without more, a
socket opened before a logout or a password reset stayed open and kept
receiving messages. So:

- every chat socket also joins a per-user group and closes itself when
  told its session has ended (`close_sockets`);
- every chat socket closes itself when its access token expires (at most
  30 minutes); the website and the app then reconnect with a fresh token,
  which only works while the person is still signed in.
"""

import asyncio
import time

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

# Close code for "sign-in ended or expired": clients reconnect with a fresh
# token while they still can. (4403, "not allowed", means don't retry.)
SESSION_ENDED = 4401


def user_group(user_id: int) -> str:
    """Channels group that every chat socket of one person joins."""
    return f"user_{user_id}"


def close_sockets(user_id: int, jti: str | None = None) -> None:
    """
    Close a person's open chat sockets.

    Args:
        user_id: whose sockets to close.
        jti: close only the sockets opened with this access token (one
            device logging out); None closes all of them (password reset).
    """
    layer = get_channel_layer()
    if layer is not None:
        async_to_sync(layer.group_send)(
            user_group(user_id), {"type": "session.revoked", "jti": jti}
        )


def end_all_sessions(user) -> None:
    """
    SECURITY: sign a person out everywhere: revoke every refresh token
    (D-051) and close every open chat socket (D-059). Used after a password
    reset and when Google proves someone else owns an unconfirmed account.
    """
    for outstanding in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=outstanding)
    close_sockets(user.pk)


class SessionSocketMixin:
    """
    For chat consumers: tie the socket's life to the sign-in that opened it.

    Call `await self.watch_session()` after accepting the socket and
    `await self.unwatch_session()` on disconnect. Needs the `token` the JWT
    middleware puts in the scope (chat/middleware.py).
    """

    async def watch_session(self) -> None:
        """Join the per-user group and plan the close at token expiry."""
        token = self.scope.get("token") or {}
        self.session_jti = token.get("jti")
        self.session_group = user_group(self.scope["user"].pk)
        await self.channel_layer.group_add(self.session_group, self.channel_name)
        expires_in = max(0, token.get("exp", time.time()) - time.time())
        self.session_timer = asyncio.get_running_loop().call_later(
            expires_in, lambda: asyncio.ensure_future(self.close(code=SESSION_ENDED))
        )

    async def unwatch_session(self) -> None:
        """Leave the per-user group and cancel the expiry close."""
        if hasattr(self, "session_timer"):
            self.session_timer.cancel()
        if hasattr(self, "session_group"):
            await self.channel_layer.group_discard(
                self.session_group, self.channel_name
            )

    async def session_revoked(self, event: dict) -> None:
        """Close when all sessions end, or when this socket's token does."""
        if event.get("jti") in (None, self.session_jti):
            await self.close(code=SESSION_ENDED)
