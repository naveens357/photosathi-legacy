"""
Tests for the business manager (D-078): jobs (app and outside), calendar
blocking, crew and tasks, "my tasks", money, staff pay, payroll and stock.

Run inside Docker:
    docker compose exec backend python manage.py test business
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from bookings.models import Booking, BusyDate, Payment
from creators.models import CreatorProfile, StudioMember
from creators.testing import make_listed

from .models import Job, StockItem, Task, Transaction


class BusinessTestCase(APITestCase):
    """A studio with one salaried and one freelance member, and a client."""

    def setUp(self):
        """Studio, two members (one on PhotoSathi), a client."""
        self.today = timezone.localdate()
        self.owner_user = User.objects.create_user("studio@example.com", role="creator")
        self.studio = make_listed(
            CreatorProfile.objects.create(
                user=self.owner_user,
                kind=CreatorProfile.Kind.STUDIO,
                business_name="Lens Studio",
                district="Kathmandu",
            )
        )
        self.editor_user = User.objects.create_user(
            "editor@example.com", role="creator"
        )
        self.editor_profile = CreatorProfile.objects.create(user=self.editor_user)
        self.editor = StudioMember.objects.create(
            studio=self.studio,
            creator=self.editor_profile,
            role=StudioMember.Role.EDITOR,
            status=StudioMember.Status.ACTIVE,
        )
        self.assistant = StudioMember.objects.create(
            studio=self.studio,
            name="Hari",
            role=StudioMember.Role.ASSISTANT,
            status=StudioMember.Status.LISTED,
        )
        self.client_user = User.objects.create_user("client@example.com")
        self.client.force_authenticate(self.owner_user)

    def outside_job(self, **extra):
        """Create an outside job through the API."""
        data = {
            "title": "Sharma wedding",
            "client_name": "Ram Sharma",
            "event_dates": [(self.today + timedelta(days=20)).isoformat()],
            "district": "Kathmandu",
            "price_npr": 150000,
            **extra,
        }
        response = self.client.post(reverse("business-job-list"), data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return Job.objects.get(pk=response.data["id"])


class JobTests(BusinessTestCase):
    """Outside jobs, app jobs and the calendar."""

    def test_outside_job_blocks_the_calendar(self):
        """A confirmed outside job marks its days busy; cancelling frees them."""
        job = self.outside_job()
        day = job.event_dates[0]
        self.assertTrue(
            BusyDate.objects.filter(creator=self.studio, date=day, job=job).exists()
        )
        # Clients searching for that day don't see the studio.
        self.client.force_authenticate(None)
        ids = [
            c["id"]
            for c in self.client.get(
                reverse("creator-list"), {"available_on": day.isoformat()}
            ).data["results"]
        ]
        self.assertNotIn(self.studio.pk, ids)
        self.client.force_authenticate(self.owner_user)
        self.client.patch(
            reverse("business-job-detail", args=[job.pk]),
            {"status": "cancelled"},
            format="json",
        )
        self.assertFalse(BusyDate.objects.filter(job=job).exists())

    def test_own_busy_days_are_kept(self):
        """A day the owner marked busy themselves isn't taken over or removed."""
        day = self.today + timedelta(days=20)
        BusyDate.objects.create(creator=self.studio, date=day, note="Family")
        job = self.outside_job()
        self.client.delete(reverse("business-job-detail", args=[job.pk]))
        self.assertTrue(BusyDate.objects.filter(creator=self.studio, date=day).exists())

    def test_app_booking_becomes_a_job(self):
        """Confirmed bookings appear by themselves and can't be edited here."""
        booking = Booking.objects.create(
            client=self.client_user,
            creator=self.studio,
            event_date=self.today + timedelta(days=5),
            event_dates=[self.today + timedelta(days=5)],
            event_district="Kaski",
            event_location="Lakeside",
            offered_price_npr=90000,
            agreed_price_npr=90000,
            status=Booking.Status.CONFIRMED,
        )
        Payment.objects.create(
            booking=booking,
            amount_npr=30000,
            method="cash",
            paid_on=self.today,
            recorded_by=self.client_user,
        )
        jobs = self.client.get(reverse("business-job-list")).data["results"]
        self.assertEqual(len(jobs), 1)
        self.assertEqual(jobs[0]["source"], "app")
        self.assertEqual(jobs[0]["money"]["received"], 30000)
        response = self.client.patch(
            reverse("business-job-detail", args=[jobs[0]["id"]]),
            {"price_npr": 1000},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_job_profit(self):
        """Price minus crew fees, stock used and other costs."""
        job = self.outside_job()
        self.client.post(
            reverse("business-assignment-list"),
            {
                "job": job.pk,
                "member": self.assistant.pk,
                "role": "assistant",
                "fee_npr": 10000,
            },
            format="json",
        )
        item = StockItem.objects.create(
            owner=self.studio, name="Album", quantity=5, unit_cost_npr=8000
        )
        self.client.post(
            reverse("business-stock-move", args=[item.pk]),
            {"reason": "used", "quantity": 1, "job": job.pk},
            format="json",
        )
        self.client.post(
            reverse("business-money-list"),
            {
                "kind": "expense",
                "category": "travel",
                "amount_npr": 2000,
                "date": self.today.isoformat(),
                "job": job.pk,
            },
            format="json",
        )
        money = self.client.get(reverse("business-job-detail", args=[job.pk])).data[
            "money"
        ]
        self.assertEqual(money["crew"], 10000)
        self.assertEqual(money["stock"], 8000)
        self.assertEqual(money["other"], 2000)
        self.assertEqual(money["profit"], 150000 - 20000)

    def test_other_owners_cannot_see(self):
        """SECURITY: another creator gets 404; a client can't use it at all."""
        job = self.outside_job()
        other = User.objects.create_user("other@example.com", role="creator")
        self.client.force_authenticate(other)
        self.assertEqual(
            self.client.get(reverse("business-job-detail", args=[job.pk])).status_code,
            404,
        )
        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.get(reverse("business-summary")).status_code, 403)


class TeamAndTaskTests(BusinessTestCase):
    """Crew, tasks and "my tasks"."""

    def test_cannot_assign_someone_elses_member(self):
        """SECURITY: members must be on the owner's team."""
        job = self.outside_job()
        stranger_studio = CreatorProfile.objects.create(
            user=User.objects.create_user("s2@example.com", role="creator")
        )
        theirs = StudioMember.objects.create(
            studio=stranger_studio, name="X", role="editor", status="listed"
        )
        response = self.client.post(
            reverse("business-assignment-list"),
            {"job": job.pk, "member": theirs.pk, "role": "editor", "fee_npr": 0},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_member_sees_and_updates_own_tasks_only(self):
        """The editor sees their task without money, and can only change status."""
        job = self.outside_job()
        self.client.post(
            reverse("business-task-list"),
            {
                "job": job.pk,
                "assignee": self.editor.pk,
                "kind": "deliverable",
                "title": "Edit 400 photos",
                "due_date": (self.today + timedelta(days=30)).isoformat(),
            },
            format="json",
        )
        self.client.post(
            reverse("business-task-list"), {"title": "Owner-only task"}, format="json"
        )
        self.client.force_authenticate(self.editor_user)
        tasks = self.client.get(reverse("business-my-task-list")).data
        self.assertEqual([t["title"] for t in tasks], ["Edit 400 photos"])
        self.assertEqual(tasks[0]["studio"], "Lens Studio")
        self.assertNotIn("price_npr", str(tasks))
        response = self.client.patch(
            reverse("business-my-task-detail", args=[tasks[0]["id"]]),
            {"status": "done", "title": "Changed"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        task = Task.objects.get(pk=tasks[0]["id"])
        self.assertEqual((task.status, task.title), ("done", "Edit 400 photos"))
        self.assertIsNotNone(task.done_at)
        # The editor still can't open the studio's books.
        self.assertEqual(
            self.client.get(reverse("business-job-detail", args=[job.pk])).status_code,
            404,
        )


class MoneyTests(BusinessTestCase):
    """Books, pay and payroll."""

    def test_category_must_match_kind(self):
        """Money in can't be filed as rent."""
        response = self.client.post(
            reverse("business-money-list"),
            {
                "kind": "income",
                "category": "rent",
                "amount_npr": 500,
                "date": self.today.isoformat(),
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_payroll_once_per_month_and_staff_report(self):
        """Salaries are recorded once; fees owed shrink as they're paid."""
        self.client.put(
            reverse("business-member-pay", args=[self.editor.pk]),
            {"pay_type": "salary", "monthly_salary_npr": 40000},
            format="json",
        )
        month = f"{self.today.year:04d}-{self.today.month:02d}"
        first = self.client.post(
            reverse("business-payroll"), {"month": month}, format="json"
        )
        again = self.client.post(
            reverse("business-payroll"), {"month": month}, format="json"
        )
        self.assertEqual((first.data["created"], again.data["created"]), (1, 0))

        job = self.outside_job()
        self.client.post(
            reverse("business-assignment-list"),
            {
                "job": job.pk,
                "member": self.assistant.pk,
                "role": "assistant",
                "fee_npr": 12000,
            },
            format="json",
        )
        self.client.post(
            reverse("business-money-list"),
            {
                "kind": "expense",
                "category": "freelancer",
                "amount_npr": 5000,
                "date": self.today.isoformat(),
                "member": self.assistant.pk,
            },
            format="json",
        )
        report = self.client.get(reverse("business-team")).data
        rows = {row["member_id"]: row for row in report["members"]}
        self.assertEqual(rows[self.editor.pk]["salary_paid"], 40000)
        self.assertEqual(rows[self.assistant.pk]["owed"], 7000)
        self.assertEqual(report["totals"]["freelancer_paid"], 5000)

    def test_future_payroll_refused(self):
        """No paying next month's salary in advance by mistake."""
        response = self.client.post(
            reverse("business-payroll"),
            {"month": f"{self.today.year + 1}-01"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_summary_and_ledger_include_app_payments(self):
        """A payment recorded on a booking counts once, as money in."""
        booking = Booking.objects.create(
            client=self.client_user,
            creator=self.studio,
            event_date=self.today,
            event_dates=[self.today],
            event_district="Kaski",
            event_location="Lakeside",
            offered_price_npr=50000,
            agreed_price_npr=50000,
            status=Booking.Status.COMPLETED,
        )
        Payment.objects.create(
            booking=booking,
            amount_npr=50000,
            method="cash",
            paid_on=self.today,
            recorded_by=self.client_user,
        )
        Transaction.objects.create(
            owner=self.studio,
            kind="expense",
            category="rent",
            amount_npr=20000,
            date=self.today,
        )
        data = self.client.get(reverse("business-summary")).data
        self.assertEqual(data["this_month"]["income"], 50000)
        self.assertEqual(data["this_month"]["profit"], 30000)
        ledger = self.client.get(reverse("business-ledger")).data
        self.assertEqual({line["source"] for line in ledger}, {"app", "manual"})


class StockTests(BusinessTestCase):
    """Albums, frames and the like."""

    def test_purchase_use_and_low_stock(self):
        """Buying adds stock and an expense; using can't go below zero."""
        item = self.client.post(
            reverse("business-stock-list"),
            {"name": "12x36 album", "category": "album", "quantity": 0, "low_at": 2},
            format="json",
        ).data
        bought = self.client.post(
            reverse("business-stock-move", args=[item["id"]]),
            {"reason": "purchase", "quantity": 3, "unit_cost_npr": 7000},
            format="json",
        )
        self.assertEqual(bought.data["quantity"], 3)
        self.assertTrue(
            Transaction.objects.filter(category="stock", amount_npr=21000).exists()
        )
        too_many = self.client.post(
            reverse("business-stock-move", args=[item["id"]]),
            {"reason": "used", "quantity": 4},
            format="json",
        )
        self.assertEqual(too_many.status_code, 400)
        self.client.post(
            reverse("business-stock-move", args=[item["id"]]),
            {"reason": "used", "quantity": 2},
            format="json",
        )
        summary = self.client.get(reverse("business-summary")).data
        self.assertEqual([s["name"] for s in summary["low_stock"]], ["12x36 album"])

    def test_quantity_only_changes_through_movements(self):
        """Editing an item can't rewrite its quantity."""
        item = StockItem.objects.create(owner=self.studio, name="Frame A4", quantity=4)
        self.client.patch(
            reverse("business-stock-detail", args=[item.pk]),
            {"quantity": 99},
            format="json",
        )
        item.refresh_from_db()
        self.assertEqual(item.quantity, 4)
