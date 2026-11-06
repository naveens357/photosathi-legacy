"""
REST API for chat (D-019).

    GET  /api/v1/conversations/                 my inbox
    POST /api/v1/conversations/                 start/open a chat with a
                                                creator ({"creator": <profile id>})
    GET  /api/v1/conversations/<id>/            one conversation
    GET  /api/v1/conversations/<id>/messages/   history (marks them read)
    POST /api/v1/conversations/<id>/messages/   send a message ({"body": ...})
    POST /api/v1/conversations/<id>/block/      block the other person (D-059)
    DELETE /api/v1/conversations/<id>/block/    unblock them

Live delivery uses the WebSocket in consumers.py; these endpoints load
history and work as a fallback when the socket is down.
"""

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db.models import Count, OuterRef, Q, Subquery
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
from notifications.models import Notification
from notifications.services import mark_read

from .models import Block, Conversation, Message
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
        queryset = Conversation.objects.filter(
            Q(client=user) | Q(creator=user)
        ).select_related("client__creator_profile", "creator__creator_profile")
        if self.action != "list":
            return queryset
        # D-076: the inbox preview and unread badge come from this one
        # query. Read per conversation, they cost about four queries each
        # (an "N+1"), which grows with every new chat.
        latest = Message.objects.filter(conversation=OuterRef("pk")).order_by(
            "-created_at"
        )
        return queryset.annotate(
            unread=Count(
                "messages",
                filter=Q(messages__is_read=False) & ~Q(messages__sender=user),
            ),
            **{
                f"last_{field}": Subquery(latest.values(field)[:1])
                for field in ("id", "sender", "body", "is_read", "created_at")
            },
        )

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
        if Block.between(request.user, profile.user):
            raise PermissionDenied("You can't message this person.")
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
        mark_read(request.user, Notification.Target.CONVERSATION, conversation.pk)
        messages = conversation.messages.all()
        return Response(MessageSerializer(messages, many=True).data)

    @action(detail=True, methods=["post", "delete"])
    def block(self, request: Request, pk=None) -> Response:
        """
        POST: block the other person in this conversation; DELETE: unblock.

        Blocking works both ways (D-059): neither person can message the
        other until the blocker unblocks. Only the blocker can undo it.

        Returns:
            The conversation, with `blocked` updated.
        """
        conversation = self.get_object()
        other = conversation.other_party(request.user)
        if request.method == "POST":
            Block.objects.get_or_create(blocker=request.user, blocked=other)
        else:
            Block.objects.filter(blocker=request.user, blocked=other).delete()
        return Response(self.get_serializer(conversation).data)
