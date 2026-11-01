"""
Chat rules shared by the REST views and the WebSocket consumer, so both
paths save and check messages in exactly the same way.
"""

from rest_framework.exceptions import ValidationError

from notifications import events

from .models import Block, Conversation, Message

MAX_MESSAGE_LENGTH = 2000


def save_message(conversation: Conversation, sender, body: str) -> Message:
    """
    Store a message and bump the conversation to the top of both inboxes.

    Args:
        conversation: a conversation the sender is part of (checked by caller).
        sender: the user sending it.
        body: the text as typed.

    Returns:
        The saved Message.

    Raises:
        ValidationError: empty, longer than 2000 characters, or one of the
            two people has blocked the other (D-059).
    """
    if Block.between(conversation.client, conversation.creator):
        raise ValidationError({"body": "You can't send messages in this conversation."})
    body = (body or "").strip()
    if not body:
        raise ValidationError({"body": "Message can't be empty."})
    if len(body) > MAX_MESSAGE_LENGTH:
        raise ValidationError({"body": "Keep messages under 2000 characters."})
    message = Message.objects.create(
        conversation=conversation, sender=sender, body=body
    )
    conversation.save(update_fields=["updated_at"])
    events.chat_message(conversation, sender)  # D-060
    return message


def message_payload(message: Message) -> dict:
    """The JSON shape of a message, used by both REST and WebSocket."""
    return {
        "id": message.pk,
        "conversation": message.conversation_id,
        "sender": message.sender_id,
        "body": message.body,
        "is_read": message.is_read,
        "created_at": message.created_at.isoformat(),
    }


def group_name(conversation_id: int) -> str:
    """Channels group that every open tab of a conversation joins."""
    return f"chat_{conversation_id}"
