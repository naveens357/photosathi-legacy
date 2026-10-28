"""
JWT authentication for WebSocket connections (D-019).

Browsers can't add an `Authorization` header to a WebSocket, so the access
token is passed as `?token=...` and checked here before the consumer runs.
"""

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError


@database_sync_to_async
def user_from_token(raw_token: str):
    """
    Turn a JWT access token into a user.

    Returns:
        The active user, or AnonymousUser if the token is missing,
        expired, forged, or belongs to a deactivated account.
    """
    authenticator = JWTAuthentication()
    try:
        validated = authenticator.get_validated_token(raw_token)
        return authenticator.get_user(validated)
    except (InvalidToken, TokenError, AuthenticationFailed):
        return AnonymousUser()


class JWTAuthMiddleware:
    """ASGI middleware that sets `scope["user"]` from the `token` query value."""

    def __init__(self, inner):
        """Wrap the next ASGI application."""
        self.inner = inner

    async def __call__(self, scope, receive, send):
        """Authenticate, then hand over to the wrapped application."""
        query = parse_qs(scope.get("query_string", b"").decode())
        token = query.get("token", [""])[0]
        scope["user"] = await user_from_token(token) if token else AnonymousUser()
        return await self.inner(scope, receive, send)
