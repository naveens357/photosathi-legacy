"""
Tests for in-app notifications (D-060): who hears about what, merged
message lines, marking read, and privacy.

Run inside Docker:
    docker compose exec backend python manage.py test notifications
"""

from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APITestCase

from bookings import tests as booking_tests
from chat.models import Conversation
from chat.services import save_message
from chat.tests import IN_MEMORY_LAYER

from .models import Notification


@override_settings(CHANNEL_LAYERS=IN_MEMORY_LAYER)
class NotificationTests(APITestCase):
    """Uses the booking flow tests' people, package and helpers."""

    # Borrowed, not inherited or imported by name, so the booking tests
    # don't run a second time here.
    setUp = booking_tests.BookingFlowTests.setUp
    request_booking = booking_tests.BookingFlowTests.request_booking
    act = booking_tests.BookingFlowTests.act

    def texts(self, user):
        """Every notification text for `user`, newest first."""
        return list(
            Notification.objects.filter(user=user).values_list("text", flat=True)
        )

    def test_booking_request_and_reply_notify_the_other_side(self):
        """The creator hears about the request, the client about the answer."""
        booking_id = self.request_booking().data["id"]
        self.assertIn("New booking request from sita", self.texts(self.creator_user)[0])
        self.act(self.creator_user, booking_id, "accept")
        self.assertIn("accepted your booking", self.texts(self.client_user)[0])
        # Nobody is told about their own action.
        self.assertEqual(len(self.texts(self.creator_user)), 1)

    def test_opening_the_booking_marks_it_read(self):
        """Seeing the booking clears its notifications from the badge."""
        booking_id = self.request_booking().data["id"]
        self.client.force_authenticate(self.creator_user)
        self.assertEqual(self.client.get(reverse("notifications")).data["unread"], 1)
        self.client.get(reverse("booking-detail", args=[booking_id]))
        self.assertEqual(self.client.get(reverse("notifications")).data["unread"], 0)

    def test_messages_merge_into_one_line(self):
        """Three unread messages are one notification that counts them."""
        conversation = Conversation.objects.create(
            client=self.client_user, creator=self.creator_user
        )
        for body in ("Hi", "Are you free?", "In December"):
            save_message(conversation, self.client_user, body)
        notes = Notification.objects.filter(user=self.creator_user)
        self.assertEqual(notes.count(), 1)
        self.assertEqual(notes.get().count, 3)
        self.assertIn("3 new messages", notes.get().text)

    def test_reading_the_chat_clears_its_notification(self):
        """Opening the conversation marks its message notification read."""
        conversation = Conversation.objects.create(
            client=self.client_user, creator=self.creator_user
        )
        save_message(conversation, self.client_user, "Hi")
        self.client.force_authenticate(self.creator_user)
        self.client.get(reverse("conversation-messages", args=[conversation.pk]))
        self.assertFalse(Notification.objects.filter(is_read=False).exists())

    def test_mark_all_read(self):
        """POST notifications/read/ with no target clears the badge."""
        self.request_booking()
        self.client.force_authenticate(self.creator_user)
        self.client.post(reverse("notifications-read"))
        self.assertEqual(self.client.get(reverse("notifications")).data["unread"], 0)

    def test_nobody_sees_or_reads_others_notifications(self):
        """SECURITY: lists are per person; others' ids give 404."""
        self.request_booking()
        note = Notification.objects.get(user=self.creator_user)
        self.client.force_authenticate(self.stranger)
        self.assertEqual(self.client.get(reverse("notifications")).data["results"], [])
        response = self.client.post(reverse("notification-read", args=[note.pk]))
        self.assertEqual(response.status_code, 404)
        note.refresh_from_db()
        self.assertFalse(note.is_read)
