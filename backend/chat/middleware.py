"""
JWT authentication for WebSocket connections (D-019, D-029).

The website's browser sends the httpOnly `ps_access` cookie with the
WebSocket handshake, so no token appears in JavaScript or the URL. Apps
that can't use cookies may pass `?token=<access token>` instead.
"""

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser
from django.http.cookie import parse_cookie
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

from accounts.authentication import ACCESS_COOKIE


@database_sync_to_async
def user_from_token(raw_token: str) -> tuple:
    """
    Turn a JWT access token into a user.

    Returns:
        (user, token claims). The user is AnonymousUser and the claims
        empty if the token is missing, expired, forged, or belongs to a
        deactivated account. The claims (`jti`, `exp`) let the socket
        close when this sign-in ends (D-059).
    """
    authenticator = JWTAuthentication()
    try:
        validated = authenticator.get_validated_token(raw_token)
        return authenticator.get_user(validated), dict(validated.payload)
    except (InvalidToken, TokenError, AuthenticationFailed):
        return AnonymousUser(), {}


def token_from_scope(scope) -> str:
    """The access token from the auth cookie, else from `?token=`."""
    for name, value in scope.get("headers", []):
        if name == b"cookie":
            # Django's lenient parser, as for normal requests. Python's
            # SimpleCookie gives up on the whole header when one cookie holds
            # JSON (Google sign-in's `g_state`), losing the login cookie.
            cookies = parse_cookie(value.decode("latin-1"))
            if ACCESS_COOKIE in cookies:
                return cookies[ACCESS_COOKIE]
    query = parse_qs(scope.get("query_string", b"").decode())
    return query.get("token", [""])[0]


class JWTAuthMiddleware:
    """ASGI middleware that sets `scope["user"]` from the cookie or query token."""

    def __init__(self, inner):
        """Wrap the next ASGI application."""
        self.inner = inner

    async def __call__(self, scope, receive, send):
        """Authenticate, then hand over to the wrapped application."""
        token = token_from_scope(scope)
        user, claims = await user_from_token(token) if token else (AnonymousUser(), {})
        scope["user"] = user
        scope["token"] = claims
        return await self.inner(scope, receive, send)
