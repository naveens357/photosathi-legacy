"""Serializers for conversations and messages."""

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
        message = conversation.messages.order_by("-created_at").first()
        return MessageSerializer(message).data if message else None

    def get_blocked(self, conversation: Conversation) -> str | None:
        """
        "by_me" if the viewer blocked the other person, "by_them" if the
        other person blocked the viewer, else None (D-059). The chat window
        uses it to replace the message box with an explanation.
        """
        viewer = self._viewer()
        other = conversation.other_party(viewer)
        if Block.objects.filter(blocker=viewer, blocked=other).exists():
            return "by_me"
        if Block.objects.filter(blocker=other, blocked=viewer).exists():
            return "by_them"
        return None

    def get_unread_count(self, conversation: Conversation) -> int:
        """Messages from the other person the viewer hasn't opened yet."""
        return (
            conversation.messages.filter(is_read=False)
            .exclude(sender=self._viewer())
            .count()
        )
