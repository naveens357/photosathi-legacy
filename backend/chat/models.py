"""
Conversation and Message models for 1-to-1 chat (D-019).
"""

from django.conf import settings
from django.db import models


class Conversation(models.Model):
    """
    The single chat thread between one client and one creator.

    The unique constraint means a client who messages the same creator
    twice always lands in the same thread, so history is never split.
    """

    client = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="client_conversations",
    )
    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="creator_conversations",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    # Bumped on every message so the inbox can list newest threads first.
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["client", "creator"], name="one_conversation_per_pair"
            )
        ]

    def __str__(self) -> str:
        """Both participants, for the admin."""
        return f"{self.client} <-> {self.creator}"

    def has_participant(self, user) -> bool:
        """True if `user` is one of the two people in this conversation."""
        return user.pk in (self.client_id, self.creator_id)

    def other_party(self, user):
        """The participant who is not `user`."""
        return self.creator if user.pk == self.client_id else self.client


class Message(models.Model):
    """One chat message. `is_read` drives the unread badge in the inbox."""

    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+"
    )
    body = models.TextField(max_length=2000)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        """First words of the message, for the admin."""
        return f"{self.sender}: {self.body[:40]}"


class Block(models.Model):
    """
    One person blocking another in chat (D-059).

    While a block exists, in either direction, neither person can start a
    conversation with the other or send them a message. Old messages stay
    visible, so nothing either side may need as evidence disappears.
    """

    blocker = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="blocks_made"
    )
    blocked = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["blocker", "blocked"], name="one_block_per_pair"
            )
        ]

    def __str__(self) -> str:
        """Who blocked whom, for the admin."""
        return f"{self.blocker} blocked {self.blocked}"

    @staticmethod
    def between(a, b) -> bool:
        """True if either person has blocked the other."""
        return Block.objects.filter(
            models.Q(blocker=a, blocked=b) | models.Q(blocker=b, blocked=a)
        ).exists()
