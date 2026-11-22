"""The Notification model behind the in-app bell (D-060)."""

from django.conf import settings
from django.db import models


class Notification(models.Model):
    """
    One thing that happened that a person should know about.

    `target_type` and `target_id` say what it is about (a booking, a
    conversation...) rather than storing a web address, so the website
    and the app can each open their own screen for it. Message
    notifications are merged per conversation while unread (`count`), so a
    burst of messages is one line in the bell, not twenty.
    """

    class Target(models.TextChoices):
        """What a notification opens when tapped."""

        BOOKING = "booking", "Booking"
        CONVERSATION = "conversation", "Conversation"
        PROJECT = "project", "Project"
        INVITATION = "invitation", "Studio invitation"
        TEAM = "team", "Studio team"
        REVIEWS = "reviews", "Reviews"
        # D-079: a follow-up task in the business manager.
        FOLLOWUP = "followup", "Follow-up"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    text = models.CharField(max_length=200)
    target_type = models.CharField(max_length=12, choices=Target.choices)
    target_id = models.PositiveIntegerField(null=True, blank=True)
    # How many events this line stands for (merged messages).
    count = models.PositiveSmallIntegerField(default=1)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    # Moves when merged messages arrive, so the line rises to the top.
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["user", "is_read"])]

    def __str__(self) -> str:
        """Recipient and text, for the admin."""
        return f"{self.user}: {self.text}"
