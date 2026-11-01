"""
Creating and clearing notifications (D-060).

Other apps don't build Notification rows themselves: they call the
functions in events.py, which word each event, and those call these.
"""

from datetime import timedelta

from django.utils import timezone

from .models import Notification

Target = Notification.Target

# Read notifications older than this are deleted, so the table stays small.
KEEP_READ_DAYS = 90


def notify(user, text: str, target_type: str, target_id: int | None = None) -> None:
    """
    Add one notification for `user`.

    Nobody is notified about their own actions (callers pass the other
    person), and deactivated accounts get nothing.
    """
    if user is None or not user.is_active:
        return
    Notification.objects.create(
        user=user, text=text[:200], target_type=target_type, target_id=target_id
    )


def notify_messages(user, sender_name: str, target_type: str, target_id: int) -> None:
    """
    Tell `user` about a new message, merged with any unread one for the
    same chat: "Aarav sent you 3 messages" instead of three lines.
    """
    if user is None or not user.is_active:
        return
    existing = Notification.objects.filter(
        user=user, target_type=target_type, target_id=target_id, is_read=False
    ).first()
    if existing is None:
        notify(user, f"{sender_name} sent you a message", target_type, target_id)
        return
    existing.count += 1
    where = " in your project chat" if target_type == Target.PROJECT else ""
    existing.text = f"{existing.count} new messages{where}, latest from {sender_name}"[
        :200
    ]
    existing.save(update_fields=["count", "text", "updated_at"])


def mark_read(user, target_type: str, target_id: int) -> None:
    """
    Mark notifications about one thing as read, because the person has
    just opened it (a booking, a chat), so the bell never nags about
    something already seen.
    """
    if user.is_authenticated:
        Notification.objects.filter(
            user=user, target_type=target_type, target_id=target_id, is_read=False
        ).update(is_read=True)


def prune(user) -> None:
    """Delete this person's read notifications older than KEEP_READ_DAYS."""
    cutoff = timezone.now() - timedelta(days=KEEP_READ_DAYS)
    Notification.objects.filter(user=user, is_read=True, updated_at__lt=cutoff).delete()
