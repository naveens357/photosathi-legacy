"""
Project rules (D-044), shared by the REST views and the WebSocket
consumer so both check membership and save messages the same way.

Who can do what:
- the owner (the client or studio who created it) sees and edits it;
- a creator hired into it, once their booking is confirmed (or later
  delivered or completed), is a member: they see the team and join the
  group chat;
- a creator with a request still open sees the brief so they can decide,
  but can't read or write the chat yet.
"""

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from bookings.models import Booking
from notifications import events
from notifications import services as notifications
from notifications.models import Notification

from .models import Project, ProjectMessage, ProjectReadMark

MAX_MESSAGE_LENGTH = 2000

# Bookings whose creator is part of the team.
HIRED = (
    Booking.Status.CONFIRMED,
    Booking.Status.DELIVERED,
    Booking.Status.COMPLETED,
)
# Bookings whose creator may read the brief while deciding.
INVITED = (Booking.Status.REQUESTED, Booking.Status.COUNTERED)


def role_in_project(project: Project, user, team=None) -> str | None:
    """
    "owner", "member", "invited", or None for anyone else.

    SECURITY: everything else about access is built on this one function.

    Args:
        team: the project's hired and invited bookings with their creators,
            when already loaded (the projects list, D-076), so no query
            is needed. Bookings in other statuses never give a role, so
            leaving them out changes nothing.
    """
    if not user.is_authenticated:
        return None
    if project.owner_id == user.pk:
        return "owner"
    if team is not None:
        statuses = {b.status for b in team if b.creator.user_id == user.pk}
    else:
        statuses = set(
            project.bookings.filter(creator__user=user).values_list("status", flat=True)
        )
    if statuses & set(HIRED):
        return "member"
    if statuses & set(INVITED):
        return "invited"
    return None


def can_chat(project: Project, user) -> bool:
    """Owner and hired members share the group chat."""
    return role_in_project(project, user) in ("owner", "member")


def save_project_message(project: Project, sender, body: str) -> ProjectMessage:
    """
    Store a group message and bump the project to the top of every list.

    Raises:
        ValidationError: empty, too long, or the project was cancelled.
    """
    if project.status == Project.Status.CANCELLED:
        raise ValidationError({"body": "This project was cancelled."})
    body = (body or "").strip()
    if not body:
        raise ValidationError({"body": "Message can't be empty."})
    if len(body) > MAX_MESSAGE_LENGTH:
        raise ValidationError({"body": "Keep messages under 2000 characters."})
    message = ProjectMessage.objects.create(project=project, sender=sender, body=body)
    project.save(update_fields=["updated_at"])
    # The sender has read everything up to their own message.
    mark_read(project, sender)
    events.project_message(project, sender, team_members(project))  # D-060
    return message


def team_members(project: Project) -> list:
    """Everyone in the group chat: the owner and every hired creator."""
    hired = project.bookings.filter(status__in=HIRED).select_related("creator__user")
    return [project.owner, *{b.creator.user for b in hired}]


def mark_read(project: Project, user) -> None:
    """Record that `user` has seen the group chat up to now."""
    ProjectReadMark.objects.update_or_create(
        project=project, user=user, defaults={"last_read_at": timezone.now()}
    )
    notifications.mark_read(user, Notification.Target.PROJECT, project.pk)


def unread_count(project: Project, user) -> int:
    """Messages from others since `user` last opened the chat."""
    mark = ProjectReadMark.objects.filter(project=project, user=user).first()
    messages = project.messages.exclude(sender=user)
    if mark:
        messages = messages.filter(created_at__gt=mark.last_read_at)
    return messages.count()


def sender_name(user) -> str:
    """Studio business name, else full name, else email prefix."""
    profile = getattr(user, "creator_profile", None)
    if profile is not None:
        return profile.display_name
    return user.get_full_name() or user.email.split("@")[0]


def message_payload(message: ProjectMessage) -> dict:
    """JSON shape of a group message, for REST and WebSocket alike."""
    sender = message.sender
    return {
        "id": message.pk,
        "project": message.project_id,
        "sender": sender.pk,
        "sender_name": sender_name(sender),
        "sender_avatar": sender.avatar.url if sender.avatar else None,
        "body": message.body,
        "created_at": message.created_at.isoformat(),
    }


def group_name(project_id: int) -> str:
    """Channels group every open tab of a project chat joins."""
    return f"project_{project_id}"
