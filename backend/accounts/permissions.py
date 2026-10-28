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


class IsStudio(BasePermission):
    """SECURITY: allow only signed-in creators registered as a studio (D-025)."""

    message = "Only studio accounts can do this."

    def has_permission(self, request, view) -> bool:
        """Return True if the request comes from a signed-in studio."""
        user = request.user
        return bool(user and user.is_authenticated and user.is_studio)


class CanHire(BasePermission):
    """SECURITY: allow clients and studios, the two account types that hire."""

    message = "Only clients and studios can hire creators."

    def has_permission(self, request, view) -> bool:
        """Return True for a signed-in client or studio."""
        user = request.user
        return bool(user and user.is_authenticated and user.can_hire)


class IsPlatformAdmin(BasePermission):
    """SECURITY: allow only signed-in users with the Admin role."""

    message = "Only platform admins can do this."

    def has_permission(self, request, view) -> bool:
        """Return True if the request comes from a signed-in Admin."""
        user = request.user
        return bool(user and user.is_authenticated and user.is_platform_admin)
