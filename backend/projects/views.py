"""
Project API (D-044), mounted at `/api/v1/`.

    GET    /api/v1/projects/                     projects I own, am hired on
                                                 or am invited to
    POST   /api/v1/projects/                     create one (clients, studios)
    GET    /api/v1/projects/<id>/                brief and team
    PATCH  /api/v1/projects/<id>/                owner edits the brief
    POST   /api/v1/projects/<id>/complete/       owner marks it done
    POST   /api/v1/projects/<id>/cancel/         owner cancels it
    GET    /api/v1/projects/<id>/messages/       group chat history
    POST   /api/v1/projects/<id>/messages/       send to the group

Hiring into a project is a normal booking request with `project` and
`project_role` (see bookings.serializers.BookingCreateSerializer).
"""

from django.db.models import Prefetch, Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from accounts.permissions import require_verified_email
from bookings.models import Booking

from .models import Project
from .serializers import ProjectSerializer
from .services import (
    HIRED,
    INVITED,
    can_chat,
    group_name,
    mark_read,
    message_payload,
    save_project_message,
)


class ProjectViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Projects and their group chat; see the module docstring."""

    serializer_class = ProjectSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None  # A person has a handful of projects.
    http_method_names = ["get", "post", "patch", "head", "options"]
    throttle_scope = None  # The group chat action sets "messages" (D-051).

    def get_queryset(self):
        """
        SECURITY: only projects the user owns or was asked to join.

        Everyone else gets a 404, so project ids can't be probed.
        """
        user = self.request.user
        queryset = (
            Project.objects.filter(Q(owner=user) | Q(bookings__creator__user=user))
            .distinct()
            .select_related("owner__creator_profile")
        )
        if self.action == "list":
            # D-076: every project's team in one query, reused for the
            # viewer's role, instead of four queries per project.
            queryset = queryset.prefetch_related(
                Prefetch(
                    "bookings",
                    queryset=Booking.objects.filter(
                        status__in=(*HIRED, *INVITED)
                    ).select_related("creator__user"),
                    to_attr="team_bookings",
                )
            )
        return queryset

    def perform_create(self, serializer) -> None:
        """
        Only accounts that hire (clients and studios) start projects.

        Raises:
            PermissionDenied: a freelancer or admin tried to create one.
        """
        if not self.request.user.can_hire:
            raise PermissionDenied("Only clients and studios can start projects.")
        require_verified_email(self.request.user)
        serializer.save(owner=self.request.user)

    def _owned(self) -> Project:
        """
        The project, if the requester owns it.

        Raises:
            PermissionDenied: a member or invitee tried an owner action.
        """
        project = self.get_object()
        if project.owner_id != self.request.user.pk:
            raise PermissionDenied("Only the project owner can do this.")
        return project

    def perform_update(self, serializer) -> None:
        """Only the owner edits, and only while the project is open."""
        project = self._owned()
        if project.status != Project.Status.OPEN:
            raise ValidationError({"status": "Only open projects can be edited."})
        serializer.save()

    @action(detail=True, methods=["post"])
    def complete(self, request: Request, pk=None) -> Response:
        """Mark the project done; the chat stays readable."""
        return self._set_status(Project.Status.DONE)

    @action(detail=True, methods=["post"])
    def cancel(self, request: Request, pk=None) -> Response:
        """Cancel the project; hires are cancelled on their own bookings."""
        return self._set_status(Project.Status.CANCELLED)

    def _set_status(self, new_status: str) -> Response:
        """Move an open project to done or cancelled."""
        project = self._owned()
        if project.status != Project.Status.OPEN:
            raise ValidationError({"status": "This project is already closed."})
        project.status = new_status
        project.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(project).data)

    @action(detail=True, methods=["get", "post"], throttle_scope="messages")
    def messages(self, request: Request, pk=None) -> Response:
        """
        Read the group chat (marks it read) or post to it.

        Raises:
            PermissionDenied: not the owner or a hired member.
        """
        project = self.get_object()
        if not can_chat(project, request.user):
            raise PermissionDenied(
                "You can join the group chat once your booking is confirmed."
            )
        if request.method == "POST":
            message = save_project_message(
                project, request.user, str(request.data.get("body", ""))
            )
            payload = message_payload(message)
            _broadcast(project.pk, payload)
            return Response(payload, status=status.HTTP_201_CREATED)
        mark_read(project, request.user)
        messages = project.messages.select_related("sender__creator_profile")
        return Response([message_payload(m) for m in messages])


def _broadcast(project_id: int, payload: dict) -> None:
    """Send a REST-posted message to open WebSocket tabs too."""
    from asgiref.sync import async_to_sync
    from channels.layers import get_channel_layer

    layer = get_channel_layer()
    if layer is not None:
        async_to_sync(layer.group_send)(
            group_name(project_id), {"type": "project.message", "message": payload}
        )
