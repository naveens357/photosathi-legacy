"""
Projects (D-044): a business or client plans one piece of work, such as a
promo video at their café, and hires a team into it: a content creator or
influencer, a photographer or videographer, an editor. Each hire is a
normal booking linked to the project, so prices, payments, deliverables
and reviews work exactly as before. Everyone confirmed on the project
shares one group chat to plan.
"""

from django.conf import settings
from django.db import models

from creators.choices import DISTRICT_CHOICES


class Project(models.Model):
    """One piece of work with a brief, planned by its owner."""

    class Status(models.TextChoices):
        """Open while being planned or shot; then done or cancelled."""

        OPEN = "open", "Open"
        DONE = "done", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="projects",
        # Clients and studios hire (D-025); checked again in the API.
        limit_choices_to={"role__in": ["client", "creator"]},
    )
    title = models.CharField(max_length=120)
    brief = models.TextField(max_length=3000, blank=True)
    shoot_date = models.DateField(null=True, blank=True)
    district = models.CharField(max_length=30, choices=DISTRICT_CHOICES, blank=True)
    location = models.CharField(max_length=200, blank=True)
    budget_npr = models.PositiveIntegerField(null=True, blank=True)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.OPEN, db_index=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    # Bumped on every group message so busy projects list first.
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        """Title and owner, for the admin."""
        return f"{self.title} ({self.owner})"


class ProjectMessage(models.Model):
    """One message in a project's group chat."""

    project = models.ForeignKey(
        Project, on_delete=models.CASCADE, related_name="messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+"
    )
    body = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        """First words, for the admin."""
        return f"{self.sender}: {self.body[:40]}"


class ProjectReadMark(models.Model):
    """When a member last opened the group chat, for unread counts."""

    project = models.ForeignKey(
        Project, on_delete=models.CASCADE, related_name="read_marks"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+"
    )
    last_read_at = models.DateTimeField()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["project", "user"], name="one_read_mark_per_member"
            )
        ]

    def __str__(self) -> str:
        """Who read which project, for the admin."""
        return f"{self.user} read {self.project} at {self.last_read_at:%Y-%m-%d %H:%M}"
