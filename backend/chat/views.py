"""
REST API for chat (D-019).

    GET  /api/v1/conversations/                 my inbox
    POST /api/v1/conversations/                 start/open a chat with a
                                                creator ({"creator": <profile id>})
    GET  /api/v1/conversations/<id>/            one conversation
    GET  /api/v1/conversations/<id>/messages/   history (marks them read)
    POST /api/v1/conversations/<id>/messages/   send a message ({"body": ...})

Live delivery uses the WebSocket in consumers.py; these endpoints load
history and work as a fallback when the socket is down.
"""

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from accounts.models import User
from accounts.permissions import require_verified_email
from creators.models import CreatorProfile

from .models import Conversation
from .serializers import ConversationSerializer, MessageSerializer
from .services import group_name, message_payload, save_message


class ConversationViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Inbox, opening a chat, and reading/sending messages."""

    serializer_class = ConversationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None  # Inboxes are short at FYP scale.

    def get_queryset(self):
        """SECURITY: only conversations the user is part of; others 404."""
        user = self.request.user
        return Conversation.objects.filter(
            Q(client=user) | Q(creator=user)
        ).select_related("client__creator_profile", "creator__creator_profile")

    def create(self, request: Request) -> Response:
        """
        Open the conversation with a creator, creating it the first time.

        Returns:
            201 if new, 200 if it already existed.

        Raises:
            PermissionDenied: the requester is not a Client.
            Http404: no such active creator.
        """
        # SECURITY: hirers (clients and studios, D-025) start chats; other
        # creators reply. This stops creators cold-messaging clients (D-019).
        if not request.user.can_hire:
            raise PermissionDenied("Only clients and studios can start a conversation.")
        require_verified_email(request.user)
        profile = get_object_or_404(
            CreatorProfile,
            pk=request.data.get("creator"),
            user__is_active=True,
            user__role=User.Role.CREATOR,
        )
        if profile.user_id == request.user.pk:
            raise PermissionDenied("You can't message yourself.")
        conversation, created = Conversation.objects.get_or_create(
            client=request.user, creator=profile.user
        )
        data = self.get_serializer(conversation).data
        return Response(data, status=status.HTTP_201_CREATED if created else 200)

    # Set per action below (D-051); none for the inbox itself.
    throttle_scope = None

    @action(detail=True, methods=["get", "post"], throttle_scope="messages")
    def messages(self, request: Request, pk=None) -> Response:
        """
        GET: the full history, oldest first; marks the other side's
        messages as read. POST: send `body` and push it to open sockets.
        """
        conversation = self.get_object()
        if request.method == "POST":
            message = save_message(conversation, request.user, request.data.get("body"))
            # Tell any open WebSocket tabs about the new message.
            layer = get_channel_layer()
            if layer is not None:
                async_to_sync(layer.group_send)(
                    group_name(conversation.pk),
                    {"type": "chat.message", "message": message_payload(message)},
                )
            return Response(
                MessageSerializer(message).data, status=status.HTTP_201_CREATED
            )

        conversation.messages.filter(is_read=False).exclude(sender=request.user).update(
            is_read=True
        )
        messages = conversation.messages.all()
        return Response(MessageSerializer(messages, many=True).data)
