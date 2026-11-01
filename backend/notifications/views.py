"""
REST API for the notification bell (D-060).

    GET  /api/v1/notifications/        newest 30 and the unread count
    POST /api/v1/notifications/read/   mark read: all, or one thing
                                       ({"target_type": ..., "target_id": ...})
    POST /api/v1/notifications/<id>/read/   mark one line read

The website and the app ask every 30 seconds while open. A live socket
would be quicker but adds a connection per tab for a badge; polling is
plenty at FYP scale and works when sockets are blocked.
"""

from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification
from .services import mark_read, prune

LIST_SIZE = 30


class NotificationSerializer(serializers.ModelSerializer):
    """One line in the bell."""

    class Meta:
        model = Notification
        fields = ["id", "text", "target_type", "target_id", "is_read", "updated_at"]
        read_only_fields = fields


class NotificationListView(APIView):
    """The signed-in person's newest notifications."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        """
        SECURITY: only the requester's own notifications.

        Returns:
            `unread` (a number for the badge) and `results`.
        """
        prune(request.user)
        mine = Notification.objects.filter(user=request.user)
        return Response(
            {
                "unread": mine.filter(is_read=False).count(),
                "results": NotificationSerializer(mine[:LIST_SIZE], many=True).data,
            }
        )


class MarkReadView(APIView):
    """Mark notifications read: all of them, or those about one thing."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        """Returns 204; unknown targets simply match nothing."""
        target_type = request.data.get("target_type")
        target_id = request.data.get("target_id")
        if target_type and str(target_id).isdigit():
            mark_read(request.user, str(target_type), int(target_id))
        else:
            Notification.objects.filter(user=request.user, is_read=False).update(
                is_read=True
            )
        return Response(status=204)


class MarkOneReadView(APIView):
    """Mark one notification read, when it is tapped."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        """SECURITY: someone else's notification id gives 404."""
        notification = get_object_or_404(Notification, pk=pk, user=request.user)
        notification.is_read = True
        notification.save(update_fields=["is_read"])
        return Response(status=204)
