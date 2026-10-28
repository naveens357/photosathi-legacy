"""
Role-based DRF permission classes.

Views in later sprints combine these, e.g. only a Creator may publish a
package and only a Client may request a booking. Keeping the checks here
means every rule lives in the backend, never in a front end (Guardrail 3).
"""

from rest_framework.permissions import BasePermission


class IsClient(BasePermission):
    """SECURITY: allow only signed-in users with the Client role."""

    message = "Only clients can do this."

    def has_permission(self, request, view) -> bool:
        """Return True if the request comes from a signed-in Client."""
        user = request.user
        return bool(user and user.is_authenticated and user.is_client)


class IsCreator(BasePermission):
    """SECURITY: allow only signed-in users with the Creator role."""

    message = "Only creators can do this."

    def has_permission(self, request, view) -> bool:
        """Return True if the request comes from a signed-in Creator."""
        user = request.user
        return bool(user and user.is_authenticated and user.is_creator)


class IsPlatformAdmin(BasePermission):
    """SECURITY: allow only signed-in users with the Admin role."""

    message = "Only platform admins can do this."

    def has_permission(self, request, view) -> bool:
        """Return True if the request comes from a signed-in Admin."""
        user = request.user
        return bool(user and user.is_authenticated and user.is_platform_admin)
