"""
Cookie-based JWT authentication for the website (D-029).

Why: the first prototype kept tokens in the browser's localStorage, which
any injected script could read (D-021 logged this as a limitation). Now
the website gets its tokens in httpOnly cookies, which JavaScript can't
read at all. Because browsers send cookies automatically, every unsafe
request (POST, PATCH, DELETE) that is authenticated by cookie must also
pass Django's CSRF check: the page sends the `X-CSRFToken` header copied
from the readable `csrftoken` cookie, which another website can't do.

Apps that can't use cookies (the planned mobile app, tests, scripts) keep
using the `Authorization: Bearer <token>` header, so nothing else changes.
"""

from django.conf import settings
from django.middleware.csrf import CsrfViewMiddleware
from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.tokens import RefreshToken

ACCESS_COOKIE = "ps_access"
REFRESH_COOKIE = "ps_refresh"
# The refresh cookie is only sent to the auth endpoints, never elsewhere.
REFRESH_COOKIE_PATH = "/api/v1/auth/"


class _CSRFCheck(CsrfViewMiddleware):
    """Django's CSRF middleware, used as a function: returns the failure reason."""

    def _reject(self, request, reason):
        """Return the reason instead of building an HTML error page."""
        return reason


def enforce_csrf(request) -> None:
    """
    Run Django's CSRF check on a cookie-authenticated request.

    Raises:
        PermissionDenied: the CSRF token is missing or wrong.
    """
    check = _CSRFCheck(lambda req: None)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise PermissionDenied(f"CSRF failed: {reason}")


def enforce_csrf_for_browsers(request) -> None:
    """
    CSRF-check sign-in style requests that come from a web browser.

    Browsers always send an `Origin` header on cross-site POSTs, and send
    cookies; native apps and scripts send neither and can't be tricked
    into making requests, so they skip the check.

    Raises:
        PermissionDenied: browser request without a valid CSRF token.
    """
    if "HTTP_ORIGIN" in request.META or request.COOKIES:
        enforce_csrf(request)


class CookieJWTAuthentication(JWTAuthentication):
    """
    Accept a JWT from the `Authorization` header (apps) or from the
    `ps_access` httpOnly cookie (website, with a CSRF check).
    """

    def authenticate(self, request):
        """
        Returns:
            (user, token), or None when no token was sent.

        Raises:
            AuthenticationFailed: the token is invalid or expired.
            PermissionDenied: cookie request without a valid CSRF token.
        """
        if self.get_header(request) is not None:
            return super().authenticate(request)
        raw_token = request.COOKIES.get(ACCESS_COOKIE)
        if not raw_token:
            return None
        validated = self.get_validated_token(raw_token)
        user = self.get_user(validated)
        # SECURITY: cookies are sent automatically by the browser, so prove
        # the request came from our own pages (CSRF double-submit).
        enforce_csrf(request)
        return user, validated


def _cookie_options() -> dict:
    """Shared, secure cookie settings (Secure flag on in production)."""
    return {
        "httponly": True,
        "secure": settings.AUTH_COOKIE_SECURE,
        "samesite": "Lax",
        "domain": settings.AUTH_COOKIE_DOMAIN or None,
    }


def set_auth_cookies(response, refresh: RefreshToken) -> None:
    """Put a fresh access token and its refresh token in httpOnly cookies."""
    jwt = settings.SIMPLE_JWT
    response.set_cookie(
        ACCESS_COOKIE,
        str(refresh.access_token),
        max_age=int(jwt["ACCESS_TOKEN_LIFETIME"].total_seconds()),
        path="/",
        **_cookie_options(),
    )
    response.set_cookie(
        REFRESH_COOKIE,
        str(refresh),
        max_age=int(jwt["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        path=REFRESH_COOKIE_PATH,
        **_cookie_options(),
    )


def clear_auth_cookies(response) -> None:
    """Remove both auth cookies (log out)."""
    domain = settings.AUTH_COOKIE_DOMAIN or None
    response.delete_cookie(ACCESS_COOKIE, path="/", domain=domain, samesite="Lax")
    response.delete_cookie(
        REFRESH_COOKIE, path=REFRESH_COOKIE_PATH, domain=domain, samesite="Lax"
    )
