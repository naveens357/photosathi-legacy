"""
Tests for the CRM (D-079): the client list, quotes and invoices with
PDFs, and automatic follow-ups.

Run inside Docker:
    docker compose exec backend python manage.py test business
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone

from bookings.models import Booking
from creators.models import Category
from notifications.models import Notification

from .crm import run_followups
from .models import Client, Document, Job, Task, Transaction
from .tests import BusinessTestCase


class ClientTests(BusinessTestCase):
    """The client list."""

    def test_outside_job_adds_its_client_once(self):
        """Two jobs for the same phone number share one client."""
        self.outside_job(client_phone="9800000001")
        self.outside_job(title="Sharma reception", client_phone="9800000001")
        clients = self.client.get(reverse("business-client-list")).data["results"]
        self.assertEqual(len(clients), 1)
        self.assertEqual(clients[0]["stats"]["jobs"], 2)
        self.assertEqual(clients[0]["stats"]["total_spend"], 300000)
        self.assertTrue(clients[0]["stats"]["repeat"])

    def test_app_clients_appear_and_stay(self):
        """A PhotoSathi client is listed by themselves and can't be deleted."""
        Booking.objects.create(
            client=self.client_user,
            creator=self.studio,
            event_date=self.today,
            event_dates=[self.today],
            event_district="Kaski",
            event_location="Lakeside",
            offered_price_npr=40000,
            agreed_price_npr=40000,
            status=Booking.Status.CONFIRMED,
        )
        clients = self.client.get(reverse("business-client-list")).data["results"]
        self.assertEqual(len(clients), 1)
        self.assertTrue(clients[0]["on_photosathi"])
        response = self.client.delete(
            reverse("business-client-detail", args=[clients[0]["id"]])
        )
        self.assertEqual(response.status_code, 400)

    def test_notes_tags_and_search(self):
        """Tags are cleaned; search and tag filters work; others can't see."""
        response = self.client.post(
            reverse("business-client-list"),
            {
                "name": "Gita KC",
                "tags": ["VIP", " vip ", "Referral"],
                "notes": "Prefers mornings",
            },
            format="json",
        )
        self.assertEqual(response.data["tags"], ["VIP", "Referral"])
        found = self.client.get(reverse("business-client-list"), {"tag": "VIP"}).data
        self.assertEqual(found["count"], 1)
        self.assertEqual(
            self.client.get(reverse("business-client-list"), {"q": "gita"}).data[
                "count"
            ],
            1,
        )
        self.client.force_authenticate(self.editor_user)
        self.assertEqual(
            self.client.get(
                reverse("business-client-detail", args=[response.data["id"]])
            ).status_code,
            404,
        )

    def test_follow_up_task_on_a_client(self):
        """A follow-up is linked to the client and shows on their page."""
        client = Client.objects.create(owner=self.studio, name="Ram")
        self.client.post(
            reverse("business-task-list"),
            {
                "title": "Call about pre-wedding",
                "kind": "follow_up",
                "client": client.pk,
            },
            format="json",
        )
        detail = self.client.get(
            reverse("business-client-detail", args=[client.pk])
        ).data
        self.assertEqual(
            [t["title"] for t in detail["tasks"]], ["Call about pre-wedding"]
        )


class DocumentTests(BusinessTestCase):
    """Quotes and invoices."""

    def make(self, kind="invoice", **extra):
        """Create a document through the API."""
        data = {
            "kind": kind,
            "title": "Wedding photography",
            "issue_date": self.today.isoformat(),
            "items": [
                {
                    "description": "Full-day photography",
                    "quantity": 1,
                    "unit_price_npr": 80000,
                },
                {
                    "description": "Printed album",
                    "quantity": 2,
                    "unit_price_npr": 10000,
                },
            ],
            "discount_npr": 5000,
            **extra,
        }
        response = self.client.post(
            reverse("business-document-list"), data, format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        return response.data

    def test_numbers_and_totals(self):
        """Numbered in order per kind; total is lines minus discount."""
        first = self.make()
        second = self.make()
        quote = self.make(kind="quote")
        year = self.today.year
        self.assertEqual(
            [first["number"], second["number"], quote["number"]],
            [f"INV-{year}-001", f"INV-{year}-002", f"Q-{year}-001"],
        )
        self.assertEqual((first["subtotal"], first["total"]), (100000, 95000))

    def test_bad_lines_refused(self):
        """Lines need a description and a positive quantity."""
        response = self.client.post(
            reverse("business-document-list"),
            {
                "kind": "quote",
                "title": "X",
                "issue_date": self.today.isoformat(),
                "items": [{"description": "", "quantity": 0, "unit_price_npr": 5}],
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_pdf_download_and_link(self):
        """The PDF downloads signed in, and through a signed link without."""
        doc = self.make(notes="Thank you!")
        response = self.client.get(reverse("business-document-pdf", args=[doc["id"]]))
        self.assertEqual(response["Content-Type"], "application/pdf")
        body = response.content
        self.assertTrue(body.startswith(b"%PDF-1.4"))
        self.assertIn(doc["number"].encode(), body)
        self.assertIn(b"NPR 95,000", body)
        link = self.client.post(
            reverse("business-document-pdf-link", args=[doc["id"]])
        ).data["url"]
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(link).status_code, 200)
        self.assertEqual(self.client.get(link[:-5] + "XXXX/").status_code, 404)

    def test_mark_paid_records_money_once(self):
        """Paying adds one money-in line; a paid invoice is locked."""
        job = self.outside_job()
        doc = self.make(job=job.pk)
        url = reverse("business-document-mark-paid", args=[doc["id"]])
        self.client.post(url)
        self.client.post(url)
        self.assertEqual(Transaction.objects.filter(job=job, kind="income").count(), 1)
        locked = self.client.patch(
            reverse("business-document-detail", args=[doc["id"]]),
            {"discount_npr": 0},
            format="json",
        )
        self.assertEqual(locked.status_code, 400)
        money = self.client.get(reverse("business-job-detail", args=[job.pk])).data[
            "money"
        ]
        self.assertEqual(money["received"], 95000)

    def test_quote_to_invoice(self):
        """An accepted quote becomes a draft invoice with the same lines."""
        quote = self.make(kind="quote")
        invoice = self.client.post(
            reverse("business-document-to-invoice", args=[quote["id"]])
        ).data
        self.assertEqual(invoice["kind"], "invoice")
        self.assertEqual(invoice["total"], quote["total"])
        self.assertEqual(Document.objects.get(pk=quote["id"]).status, "accepted")


class FollowUpTests(BusinessTestCase):
    """Automatic follow-ups."""

    def test_review_request_for_app_client_once(self):
        """A completed booking without a review asks the client, once."""
        booking = Booking.objects.create(
            client=self.client_user,
            creator=self.studio,
            event_date=self.today - timedelta(days=10),
            event_dates=[self.today - timedelta(days=10)],
            event_district="Kaski",
            event_location="Lakeside",
            offered_price_npr=40000,
            agreed_price_npr=40000,
            status=Booking.Status.COMPLETED,
            completed_at=timezone.now() - timedelta(days=5),
        )
        self.client.get(reverse("business-job-list"))  # Creates the job.
        run_followups(self.today)
        run_followups(self.today)
        asks = Notification.objects.filter(user=self.client_user, target_id=booking.pk)
        self.assertEqual(asks.count(), 1)

    def test_outside_review_anniversary_and_settings(self):
        """Outside jobs give the owner tasks; turning a rule off stops it."""
        wedding = Category.objects.get_or_create(
            slug="wedding", defaults={"name": "Wedding"}
        )[0]
        first_day = (self.today + timedelta(days=5)).replace(year=self.today.year - 1)
        job = Job.objects.create(
            owner=self.studio,
            title="Sharma wedding",
            client_name="Ram",
            category=wedding,
            event_dates=[first_day],
            status=Job.Status.COMPLETED,
        )
        counts = run_followups(self.today)
        self.assertEqual((counts["review_requests"], counts["anniversaries"]), (1, 1))
        titles = list(
            Task.objects.filter(owner=self.studio, kind="follow_up").values_list(
                "title", flat=True
            )
        )
        self.assertTrue(any("review" in t for t in titles))
        self.assertTrue(any("anniversary" in t for t in titles))
        self.assertTrue(
            Notification.objects.filter(
                user=self.owner_user, target_type="followup"
            ).exists()
        )
        # Nothing new the second time, and switching off check-ins works.
        self.client.put(
            reverse("business-follow-ups"),
            {"review_requests": True, "anniversaries": True, "checkins": False},
            format="json",
        )
        job.refresh_from_db()
        self.assertEqual(
            run_followups(self.today),
            {"review_requests": 0, "anniversaries": 0, "checkins": 0},
        )
