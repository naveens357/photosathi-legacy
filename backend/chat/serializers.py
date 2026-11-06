"""Serializers for conversations and messages."""

from django.db.models import Q
from rest_framework import serializers

from .models import Block, Conversation, Message


def short_name(user) -> str:
    """A client's business name (D-070), full name, or first part of their email."""
    if user.business_name:
        return user.business_name
    return user.get_full_name() or user.email.split("@")[0]


class MessageSerializer(serializers.ModelSerializer):
    """One message in a thread."""

    class Meta:
        model = Message
        fields = ["id", "conversation", "sender", "body", "is_read", "created_at"]
        read_only_fields = fields


class ConversationSerializer(serializers.ModelSerializer):
    """
    A conversation as listed in the viewer's inbox.

    `other_party` is the person the viewer is talking to, including their
    creator profile id (if any) so the app can link to the profile.
    """

    other_party = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    blocked = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id",
            "other_party",
            "last_message",
            "unread_count",
            "blocked",
            "updated_at",
        ]

    def _viewer(self):
        """The signed-in user from the request context."""
        return self.context["request"].user

    def get_other_party(self, conversation: Conversation) -> dict:
        """Name, user id, role, creator profile id and picture of the other person."""
        other = conversation.other_party(self._viewer())
        profile = getattr(other, "creator_profile", None)
        return {
            "id": other.pk,
            "name": short_name(other),
            "role": other.role,
            "creator_profile_id": profile.pk if profile else None,
            "avatar": other.avatar.url if other.avatar else None,
        }

    def get_last_message(self, conversation: Conversation) -> dict | None:
        """The newest message, for the inbox preview line."""
        if hasattr(conversation, "last_id"):
            # Read from the inbox query's annotations (D-076), so a long
            # inbox doesn't run one extra query per conversation.
            if conversation.last_id is None:
                return None
            return {
                "id": conversation.last_id,
                "conversation": conversation.pk,
                "sender": conversation.last_sender,
                "body": conversation.last_body,
                "is_read": conversation.last_is_read,
                "created_at": serializers.DateTimeField().to_representation(
                    conversation.last_created_at
                ),
            }
        message = conversation.messages.order_by("-created_at").first()
        return MessageSerializer(message).data if message else None

    def _blocks(self) -> set[tuple[int, int]]:
        """
        Every (blocker, blocked) pair the viewer is part of, read once per
        inbox instead of twice per conversation (D-076).
        """
        if not hasattr(self, "_block_pairs"):
            viewer = self._viewer()
            self._block_pairs = set(
                Block.objects.filter(Q(blocker=viewer) | Q(blocked=viewer)).values_list(
                    "blocker_id", "blocked_id"
                )
            )
        return self._block_pairs

    def get_blocked(self, conversation: Conversation) -> str | None:
        """
        "by_me" if the viewer blocked the other person, "by_them" if the
        other person blocked the viewer, else None (D-059). The chat window
        uses it to replace the message box with an explanation.
        """
        viewer = self._viewer()
        other = conversation.other_party(viewer)
        if (viewer.pk, other.pk) in self._blocks():
            return "by_me"
        if (other.pk, viewer.pk) in self._blocks():
            return "by_them"
        return None

    def get_unread_count(self, conversation: Conversation) -> int:
        """Messages from the other person the viewer hasn't opened yet."""
        if hasattr(conversation, "unread"):
            return conversation.unread  # Counted in the inbox query (D-076).
        return (
            conversation.messages.filter(is_read=False)
            .exclude(sender=self._viewer())
            .count()
        )
