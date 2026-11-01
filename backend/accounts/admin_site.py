"""
The admin site's sign-in protection (D-059).

The Django admin can verify creators, read reported chats and delete
accounts, so its login is the most valuable target on the site. Two
defences:

- a limit on failed logins per IP address (5 in 15 minutes), so a
  password can't be guessed by trying thousands of times;
- with `ADMIN_2FA` on (the default outside development), a 6-digit code
  from an authenticator app as well as the password (django-otp), so a
  leaked password alone isn't enough. Set a device up with
  `python manage.py admin_2fa <email>`.
"""

from django.conf import settings
from django.contrib.admin import AdminSite
from django.core.cache import cache
from django.http import HttpRequest, HttpResponse
from django_otp.admin import OTPAdminSite
from rest_framework.throttling import AnonRateThrottle

MAX_FAILED_LOGINS = 5
LOCKOUT_SECONDS = 15 * 60


def _failures_key(request: HttpRequest) -> str:
    """Cache key counting failed admin logins from this IP address."""
    # DRF's client-IP logic, so it reads the proxy headers the same way
    # as the API's rate limits (D-051).
    return f"admin-login-failures:{AnonRateThrottle().get_ident(request)}"


class LoginLimitMixin:
    """Refuse admin login attempts after too many failures from one IP."""

    def login(self, request: HttpRequest, extra_context=None) -> HttpResponse:
        """
        The normal admin login, counting failures.

        A failed login re-shows the form (status 200); a successful one
        redirects, which clears the count.

        Returns:
            429 while the IP is locked out, else the normal login response.
        """
        key = _failures_key(request)
        if request.method == "POST" and cache.get(key, 0) >= MAX_FAILED_LOGINS:
            return HttpResponse(
                "Too many failed logins. Try again in 15 minutes.",
                status=429,
                content_type="text/plain",
            )
        response = super().login(request, extra_context)
        if request.method == "POST":
            if response.status_code in (301, 302):
                cache.delete(key)
            else:
                cache.set(key, cache.get(key, 0) + 1, LOCKOUT_SECONDS)
        return response


class LimitedAdminSite(LoginLimitMixin, AdminSite):
    """Password-only admin with the login limit (development default)."""


class TwoStepAdminSite(LoginLimitMixin, OTPAdminSite):
    """Password plus authenticator-app code, with the login limit."""


def admin_site_class() -> type:
    """The admin site class to use, following the `ADMIN_2FA` setting."""
    return TwoStepAdminSite if settings.ADMIN_2FA else LimitedAdminSite
