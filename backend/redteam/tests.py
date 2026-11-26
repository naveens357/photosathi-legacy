"""
Red-team tests (D-082): one honest user's data, two attackers.

Alice (a client) books Carol (a creator), pays, chats and runs a project;
Carol keeps her business books. Mallory (a client) and Max (a creator)
try to read, change, delete or act on any of it. Every test states what
must happen; a failing test is a security finding.

Run inside Docker:
    docker compose exec backend python manage.py test redteam
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from bookings.models import Booking, BusyDate, Deliverable, Payment
from business.models import Client, Document, Job, StockItem, Task, Transaction
from chat.models import Conversation, Message
from creators.models import CreatorProfile, Favourite, Package, StudioMember
from creators.testing import make_listed
from notifications.models import Notification
from projects.models import Project

DENIED = {401, 403, 404}


class RedTeamBase(APITestCase):
    """The victim's data and the attackers' accounts."""

    def setUp(self):
        """Alice, Carol, their records, and the attackers Mallory and Max."""
        self.today = timezone.localdate()
        self.alice = User.objects.create_user("alice@example.com", first_name="Alice")
        self.carol_user = User.objects.create_user("carol@example.com", role="creator")
        self.carol = make_listed(
            CreatorProfile.objects.create(user=self.carol_user, district="Kathmandu")
        )
        self.mallory = User.objects.create_user("mallory@example.com")
        self.max_user = User.objects.create_user("max@example.com", role="creator")
        self.max = make_listed(
            CreatorProfile.objects.create(user=self.max_user, district="Kathmandu")
        )
        for user in (self.alice, self.mallory):
            user.email_verified = True
            user.save(update_fields=["email_verified"])

        day = self.today + timedelta(days=10)
        self.booking = Booking.objects.create(
            client=self.alice,
            creator=self.carol,
            event_date=day,
            event_dates=[day],
            event_district="Kathmandu",
            event_location="Thamel",
            offered_price_npr=50000,
            agreed_price_npr=50000,
            status=Booking.Status.CONFIRMED,
        )
        self.payment = Payment.objects.create(
            booking=self.booking,
            amount_npr=10000,
            method="cash",
            paid_on=self.today,
            recorded_by=self.alice,
        )
        self.deliverable = Deliverable.objects.create(
            booking=self.booking, title="Album"
        )
        self.conversation = Conversation.objects.create(
            client=self.alice, creator=self.carol_user
        )
        Message.objects.create(
            conversation=self.conversation, sender=self.alice, body="secret"
        )
        self.project = Project.objects.create(
            owner=self.alice, title="Launch", brief="private"
        )
        self.notification = Notification.objects.create(
            user=self.alice, text="hi", target_type="booking", target_id=self.booking.pk
        )
        self.favourite = Favourite.objects.create(user=self.alice, creator=self.carol)
        self.busy = BusyDate.objects.create(
            creator=self.carol, date=day + timedelta(days=5)
        )
        self.package = Package.objects.filter(
            creator=self.carol
        ).first() or Package.objects.create(
            creator=self.carol, title="Day", price_npr=40000
        )
        # Carol's private business records (D-078, D-079).
        self.job = Job.objects.create(
            owner=self.carol, title="Private job", price_npr=90000
        )
        self.client_rec = Client.objects.create(
            owner=self.carol, name="Ram", phone="9800000000"
        )
        self.doc = Document.objects.create(
            owner=self.carol,
            kind="invoice",
            number="INV-2026-001",
            title="Wedding",
            issue_date=self.today,
            items=[{"description": "Day", "quantity": 1, "unit_price_npr": 1000}],
        )
        self.task = Task.objects.create(owner=self.carol, title="Edit")
        self.money = Transaction.objects.create(
            owner=self.carol,
            kind="expense",
            category="rent",
            amount_npr=5000,
            date=self.today,
        )
        self.stock = StockItem.objects.create(
            owner=self.carol, name="Album", quantity=3
        )

    def as_user(self, user):
        """Act as `user` (None for an anonymous visitor)."""
        self.client.force_authenticate(user)


class CrossAccountTests(RedTeamBase):
    """IDOR: another user's ids must lead nowhere."""

    def test_bookings_payments_deliverables(self):
        """Mallory can't see or act on Alice's booking or its money."""
        self.as_user(self.mallory)
        b = self.booking.pk
        for method, url, data in [
            ("get", reverse("booking-detail", args=[b]), None),
            ("post", reverse("booking-cancel", args=[b]), {}),
            ("post", reverse("booking-complete", args=[b]), {}),
            (
                "post",
                reverse("booking-payments", args=[b]),
                {"amount_npr": 5, "method": "cash", "paid_on": self.today.isoformat()},
            ),
            ("get", reverse("booking-deliverables", args=[b]), None),
            ("post", reverse("payment-confirm", args=[self.payment.pk]), {}),
            ("delete", reverse("payment-detail", args=[self.payment.pk]), None),
            (
                "post",
                reverse("deliverable-move", args=[self.deliverable.pk]),
                {"status": "approved"},
            ),
            ("delete", reverse("deliverable-detail", args=[self.deliverable.pk]), None),
        ]:
            response = getattr(self.client, method)(url, data, format="json")
            self.assertIn(
                response.status_code,
                DENIED,
                f"{method} {url} -> {response.status_code}",
            )
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, Booking.Status.CONFIRMED)
        self.assertTrue(
            Payment.objects.filter(pk=self.payment.pk, confirmed_at=None).exists()
        )

    def test_payer_cannot_confirm_own_payment(self):
        """The side that recorded a payment can't also confirm it."""
        self.as_user(self.alice)
        response = self.client.post(reverse("payment-confirm", args=[self.payment.pk]))
        self.assertIn(response.status_code, {400, 403})

    def test_chat_and_projects(self):
        """Mallory can't read or post in Alice's chat or project."""
        self.as_user(self.mallory)
        c, p = self.conversation.pk, self.project.pk
        for method, url, data in [
            ("get", reverse("conversation-detail", args=[c]), None),
            ("get", reverse("conversation-messages", args=[c]), None),
            ("post", reverse("conversation-messages", args=[c]), {"body": "x"}),
            ("post", reverse("conversation-block", args=[c]), {}),
            ("get", reverse("project-detail", args=[p]), None),
            ("patch", reverse("project-detail", args=[p]), {"title": "pwned"}),
            ("get", reverse("project-messages", args=[p]), None),
            ("post", reverse("project-cancel", args=[p]), {}),
        ]:
            response = getattr(self.client, method)(url, data, format="json")
            self.assertIn(
                response.status_code,
                DENIED,
                f"{method} {url} -> {response.status_code}",
            )
        self.assertEqual(
            Message.objects.filter(conversation=self.conversation).count(), 1
        )

    def test_notifications_favourites_busy_days_packages(self):
        """Other people's notifications, shortlists and calendars are off limits."""
        self.as_user(self.mallory)
        self.client.post(reverse("notification-read", args=[self.notification.pk]))
        self.notification.refresh_from_db()
        self.assertFalse(self.notification.is_read)
        response = self.client.delete(
            reverse("favourite-detail", args=[self.favourite.pk])
        )
        self.assertTrue(
            Favourite.objects.filter(pk=self.favourite.pk).exists(),
            response.status_code,
        )
        self.as_user(self.max_user)
        for method, url in [
            ("delete", reverse("my-busy-date-detail", args=[self.busy.pk])),
            ("patch", reverse("my-package-detail", args=[self.package.pk])),
            ("delete", reverse("my-package-detail", args=[self.package.pk])),
        ]:
            response = getattr(self.client, method)(
                url, {"price_npr": 1}, format="json"
            )
            self.assertIn(
                response.status_code,
                DENIED,
                f"{method} {url} -> {response.status_code}",
            )
        self.assertTrue(BusyDate.objects.filter(pk=self.busy.pk).exists())

    def test_business_books(self):
        """Max (another creator) can't touch Carol's business manager."""
        self.as_user(self.max_user)
        checks = [
            ("get", reverse("business-job-detail", args=[self.job.pk])),
            ("patch", reverse("business-job-detail", args=[self.job.pk])),
            ("delete", reverse("business-job-detail", args=[self.job.pk])),
            ("get", reverse("business-client-detail", args=[self.client_rec.pk])),
            ("patch", reverse("business-client-detail", args=[self.client_rec.pk])),
            ("get", reverse("business-document-detail", args=[self.doc.pk])),
            ("get", reverse("business-document-pdf", args=[self.doc.pk])),
            ("post", reverse("business-document-pdf-link", args=[self.doc.pk])),
            ("post", reverse("business-document-mark-paid", args=[self.doc.pk])),
            ("patch", reverse("business-task-detail", args=[self.task.pk])),
            ("delete", reverse("business-money-detail", args=[self.money.pk])),
            ("post", reverse("business-stock-move", args=[self.stock.pk])),
            ("get", reverse("business-stock-history", args=[self.stock.pk])),
        ]
        for method, url in checks:
            response = getattr(self.client, method)(
                url, {"title": "x", "reason": "used", "quantity": 1}, format="json"
            )
            self.assertIn(
                response.status_code,
                DENIED,
                f"{method} {url} -> {response.status_code}",
            )
        # Linking Carol's records from Max's own requests is refused too.
        for url, data in [
            (reverse("business-task-list"), {"title": "x", "job": self.job.pk}),
            (
                reverse("business-task-list"),
                {"title": "x", "client": self.client_rec.pk},
            ),
            (
                reverse("business-money-list"),
                {
                    "kind": "income",
                    "category": "job_payment",
                    "amount_npr": 5,
                    "date": self.today.isoformat(),
                    "job": self.job.pk,
                },
            ),
            (
                reverse("business-document-list"),
                {
                    "kind": "quote",
                    "title": "x",
                    "issue_date": self.today.isoformat(),
                    "client": self.client_rec.pk,
                    "items": [{"description": "a", "quantity": 1, "unit_price_npr": 1}],
                },
            ),
        ]:
            response = self.client.post(url, data, format="json")
            self.assertEqual(
                response.status_code, 400, f"{url} -> {response.status_code}"
            )
        self.stock.refresh_from_db()
        self.assertEqual(self.stock.quantity, 3)

    def test_clients_cannot_open_business_manager(self):
        """The business manager is for creators only."""
        self.as_user(self.mallory)
        self.assertEqual(self.client.get(reverse("business-summary")).status_code, 403)


class MassAssignmentTests(RedTeamBase):
    """Fields a user must never set on themselves."""

    def test_account_fields(self):
        """No promotion to admin or self-verified email."""
        self.as_user(self.mallory)
        self.mallory.email_verified = False
        self.mallory.save(update_fields=["email_verified"])
        self.client.patch(
            reverse("me"),
            {
                "role": "admin",
                "is_staff": True,
                "is_superuser": True,
                "email_verified": True,
                "email": "x@example.com",
            },
            format="json",
        )
        self.mallory.refresh_from_db()
        self.assertEqual(self.mallory.role, "client")
        self.assertFalse(self.mallory.is_staff or self.mallory.is_superuser)
        self.assertFalse(self.mallory.email_verified)
        self.assertEqual(self.mallory.email, "mallory@example.com")

    def test_register_as_admin(self):
        """Sign-up can't create an admin."""
        self.as_user(None)
        self.client.post(
            reverse("register"),
            {
                "email": "evil@example.com",
                "password": "Long-Enough-123",
                "role": "admin",
            },
            format="json",
        )
        user = User.objects.filter(email="evil@example.com").first()
        self.assertTrue(user is None or user.role != "admin")

    def test_creator_cannot_verify_self(self):
        """Verification and checked followers are admin-only."""
        self.as_user(self.max_user)
        self.client.patch(
            reverse("creator-me"),
            {"is_verified": True, "followers_checked": True},
            format="json",
        )
        self.max.refresh_from_db()
        self.assertFalse(self.max.is_verified or self.max.followers_checked)

    def test_booking_cannot_be_created_confirmed(self):
        """A new booking always starts as a request, at the offered price."""
        self.as_user(self.mallory)
        day = self.today + timedelta(days=40)
        response = self.client.post(
            reverse("booking-list"),
            {
                "creator": self.carol.pk,
                "event_date": day.isoformat(),
                "event_district": "Kathmandu",
                "event_location": "x",
                "offered_price_npr": 1000,
                "status": "completed",
                "agreed_price_npr": 1,
                "client": self.alice.pk,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        booking = Booking.objects.get(pk=response.data["id"])
        self.assertEqual(
            (booking.status, booking.client_id), ("requested", self.mallory.pk)
        )
        self.assertIsNone(booking.agreed_price_npr)

    def test_cannot_book_hidden_creator(self):
        """Banned or unfinished profiles can't be booked through the API."""
        hidden_user = User.objects.create_user(
            "hidden@example.com", role="creator", is_active=False
        )
        hidden = CreatorProfile.objects.create(user=hidden_user)
        self.as_user(self.mallory)
        response = self.client.post(
            reverse("booking-list"),
            {
                "creator": hidden.pk,
                "event_date": (self.today + timedelta(days=40)).isoformat(),
                "event_district": "Kathmandu",
                "event_location": "x",
                "offered_price_npr": 1000,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)


class ReviewAbuseTests(RedTeamBase):
    """Reviews only from the real client of a completed booking."""

    def test_stranger_and_early_reviews(self):
        """Mallory can't review Alice's booking; Alice can't before completion."""
        url = reverse("booking-review", args=[self.booking.pk])
        data = {"rating": 1, "comment": "Terrible terrible terrible."}
        self.as_user(self.mallory)
        self.assertIn(
            self.client.post(url, data, format="json").status_code, DENIED | {400}
        )
        self.as_user(self.alice)
        self.assertIn(
            self.client.post(url, data, format="json").status_code, {400, 403}
        )

    def test_studio_invitation_not_yours(self):
        """Nobody can accept an invitation meant for someone else."""
        studio_user = User.objects.create_user("studio@example.com", role="creator")
        studio = CreatorProfile.objects.create(
            user=studio_user, kind="studio", business_name="S"
        )
        invite = StudioMember.objects.create(
            studio=studio, creator=self.carol, role="editor", status="invited"
        )
        self.as_user(self.max_user)
        self.client.post(reverse("my-invitation-accept", args=[invite.pk]))
        invite.refresh_from_db()
        self.assertEqual(invite.status, "invited")


class ExportInjectionTests(RedTeamBase):
    """D-082: text from the other side is never a spreadsheet formula."""

    def test_payment_note_formula_is_neutralised(self):
        """A client's '=HYPERLINK' note reaches Carol's CSV as plain text."""
        from bookings.insights import ledger_csv

        self.payment.note = '=HYPERLINK("http://evil.example","Click")'
        self.payment.save(update_fields=["note"])
        rows = ledger_csv(self.carol_user).splitlines()
        self.assertIn("'=HYPERLINK", rows[1])
        self.assertNotIn(",=HYPERLINK", rows[1])
