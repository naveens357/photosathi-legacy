"""
Tests for studios hiring freelancers (D-025), payment records and
deliverables (D-026).

Run inside Docker:
    docker compose exec backend python manage.py test
"""

from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import CreatorProfile
from creators.testing import make_listed

from .models import Booking, Payment

TODAY = timezone.localdate()


def make_creator(email: str, kind: str = "individual") -> CreatorProfile:
    """A creator account with a profile."""
    user = User.objects.create_user(email, role=User.Role.CREATOR, first_name=email[:4])
    return make_listed(
        CreatorProfile.objects.create(user=user, kind=kind, business_name=email[:4])
    )


def make_booking(client, creator, status=Booking.Status.CONFIRMED, **fields) -> Booking:
    """A booking with an agreed NPR 50,000 price."""
    return Booking.objects.create(
        client=client,
        creator=creator,
        event_date=fields.pop("event_date", TODAY + timedelta(days=10)),
        event_district="Kathmandu",
        event_location="Venue",
        offered_price_npr=50000,
        agreed_price_npr=50000 if status != Booking.Status.REQUESTED else None,
        status=status,
        **fields,
    )


class StudioHiringTests(APITestCase):
    """A studio books a freelancer for one of its client jobs."""

    def setUp(self):
        """Client books studio; studio will hire a freelancer."""
        self.client_user = User.objects.create_user("sita@example.com")
        self.studio = make_creator("studio@example.com", kind="studio")
        self.freelancer = make_creator("free@example.com")
        self.job = make_booking(self.client_user, self.studio)

    def hire(self, **overrides):
        """The studio sends a freelance booking request."""
        self.client.force_authenticate(self.studio.user)
        data = {
            "creator": self.freelancer.pk,
            "for_booking": self.job.pk,
            "event_date": (TODAY + timedelta(days=10)).isoformat(),
            "event_district": "Kathmandu",
            "event_location": "Venue",
            "offered_price_npr": 12000,
        }
        data.update(overrides)
        return self.client.post(reverse("booking-list"), data)

    def test_studio_hires_freelancer_for_client_job(self):
        """The freelance booking links to the job; only the studio sees the crew."""
        response = self.hire()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data["hired_by_studio"])

        detail = self.client.get(reverse("booking-detail", args=[self.job.pk])).data
        self.assertEqual(detail["crew"][0]["id"], response.data["id"])

        # SECURITY: the client never sees the studio's crew or its costs.
        self.client.force_authenticate(self.client_user)
        detail = self.client.get(reverse("booking-detail", args=[self.job.pk])).data
        self.assertEqual(detail["crew"], [])

        # The freelancer sees the studio but not the studio's client.
        self.client.force_authenticate(self.freelancer.user)
        crew = self.client.get(reverse("booking-detail", args=[response.data["id"]]))
        self.assertIsNone(crew.data["for_booking_label"])
        self.assertEqual(crew.data["my_role"], "creator")

    def test_individual_creators_cannot_hire(self):
        """SECURITY: only clients and studios may request bookings."""
        self.client.force_authenticate(self.freelancer.user)
        response = self.client.post(reverse("booking-list"), {})
        self.assertEqual(response.status_code, 403)

    def test_cannot_link_to_someone_elses_job(self):
        """SECURITY: crew can only be attached to the studio's own job."""
        other_studio = make_creator("s2@example.com", kind="studio")
        other_job = make_booking(self.client_user, other_studio)
        self.assertEqual(self.hire(for_booking=other_job.pk).status_code, 400)

    def test_cannot_book_yourself(self):
        """A studio can't send a booking to its own profile."""
        self.assertEqual(self.hire(creator=self.studio.pk).status_code, 400)


class PaymentRecordTests(APITestCase):
    """GET/POST /bookings/<id>/payments/ and /payments/<id>/confirm/."""

    def setUp(self):
        """A confirmed NPR 50,000 booking."""
        self.client_user = User.objects.create_user("sita@example.com")
        self.creator = make_creator("ram@example.com")
        self.booking = make_booking(self.client_user, self.creator)
        self.url = reverse("booking-payments", args=[self.booking.pk])

    def record(self, user, amount=20000, **extra):
        """`user` records a payment."""
        self.client.force_authenticate(user)
        data = {"amount_npr": amount, "method": "esewa", "paid_on": TODAY.isoformat()}
        data.update(extra)
        return self.client.post(self.url, data)

    def test_record_and_confirm(self):
        """Client records an advance; the creator confirms it; totals add up."""
        response = self.record(self.client_user)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(response.data["confirmed"])

        # The recorder can't confirm their own record.
        confirm = reverse("payment-confirm", args=[response.data["id"]])
        self.assertEqual(self.client.post(confirm).status_code, 400)

        self.client.force_authenticate(self.creator.user)
        self.assertTrue(self.client.post(confirm).data["confirmed"])
        totals = self.client.get(self.url).data["totals"]
        self.assertEqual(
            totals,
            {"agreed": 50000, "paid": 20000, "confirmed": 20000, "balance": 30000},
        )

    def test_overpayment_and_bad_input_refused(self):
        """More than the balance, a future date or no method gives 400."""
        self.assertEqual(self.record(self.client_user, amount=60000).status_code, 400)
        future = (TODAY + timedelta(days=1)).isoformat()
        self.assertEqual(self.record(self.client_user, paid_on=future).status_code, 400)
        self.assertEqual(
            self.record(self.client_user, method="bitcoin").status_code, 400
        )

    def test_not_before_confirmation(self):
        """No price agreed yet, so no payments."""
        Booking.objects.filter(pk=self.booking.pk).update(status="requested")
        self.assertEqual(self.record(self.client_user).status_code, 400)

    def test_only_unconfirmed_own_records_can_be_removed(self):
        """Deleting someone else's or a confirmed record is refused."""
        payment_id = self.record(self.client_user).data["id"]
        self.client.force_authenticate(self.creator.user)
        self.assertEqual(
            self.client.delete(
                reverse("payment-detail", args=[payment_id])
            ).status_code,
            400,
        )
        self.client.force_authenticate(self.client_user)
        self.assertEqual(
            self.client.delete(
                reverse("payment-detail", args=[payment_id])
            ).status_code,
            204,
        )
        self.assertFalse(Payment.objects.exists())

    def test_strangers_see_nothing(self):
        """SECURITY: non-parties get 404."""
        stranger = User.objects.create_user("x@example.com")
        self.client.force_authenticate(stranger)
        self.assertEqual(self.client.get(self.url).status_code, 404)

    def test_money_summary(self):
        """Creator's incoming total reflects the agreed price and payments."""
        self.record(self.client_user, amount=10000)
        self.client.force_authenticate(self.creator.user)
        summary = self.client.get(reverse("booking-money")).data
        self.assertEqual(summary["incoming"]["agreed"], 50000)
        self.assertEqual(summary["incoming"]["balance"], 40000)
        self.assertEqual(summary["outgoing"]["agreed"], 0)


class DeliverableTests(APITestCase):
    """Deliverables: creator adds and moves; hirer reviews."""

    def setUp(self):
        """A confirmed booking between a client and a studio."""
        self.client_user = User.objects.create_user("sita@example.com")
        self.studio = make_creator("studio@example.com", kind="studio")
        self.booking = make_booking(self.client_user, self.studio)
        self.url = reverse("booking-deliverables", args=[self.booking.pk])

    def add(self, **data):
        """The studio adds a deliverable."""
        self.client.force_authenticate(self.studio.user)
        return self.client.post(self.url, {"title": "400 edited photos", **data})

    def move(self, user, deliverable_id, status, feedback=""):
        """`user` moves a deliverable."""
        self.client.force_authenticate(user)
        return self.client.post(
            reverse("deliverable-move", args=[deliverable_id]),
            {"status": status, "feedback": feedback},
        )

    def test_full_review_cycle(self):
        """todo -> in progress -> review -> changes -> review -> approved."""
        item = self.add().data
        self.assertEqual(item["status"], "todo")
        self.assertEqual(
            self.move(self.studio.user, item["id"], "in_progress").status_code, 200
        )
        self.assertEqual(
            self.move(self.studio.user, item["id"], "in_review").status_code, 200
        )
        # Asking for changes needs a reason.
        self.assertEqual(
            self.move(self.client_user, item["id"], "changes").status_code, 400
        )
        response = self.move(self.client_user, item["id"], "changes", "Brighter please")
        self.assertEqual(response.data["feedback"], "Brighter please")
        self.move(self.studio.user, item["id"], "in_review")
        self.assertEqual(
            self.move(self.client_user, item["id"], "approved").data["status"],
            "approved",
        )
        detail = self.client.get(reverse("booking-detail", args=[self.booking.pk]))
        self.assertEqual(detail.data["progress"], {"total": 1, "approved": 1})

    def test_wrong_side_moves_are_refused(self):
        """The creator can't approve; the client can't start work."""
        item = self.add().data
        self.assertEqual(
            self.move(self.client_user, item["id"], "in_progress").status_code, 400
        )
        self.move(self.studio.user, item["id"], "in_progress")
        self.move(self.studio.user, item["id"], "in_review")
        self.assertEqual(
            self.move(self.studio.user, item["id"], "approved").status_code, 400
        )

    def test_only_creator_adds_and_assignment_is_private(self):
        """Clients can't add; crew assignment is hidden from the client."""
        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.post(self.url, {"title": "x"}).status_code, 403)

        freelancer = make_creator("free@example.com")
        crew = make_booking(self.studio.user, freelancer, for_booking=self.booking)
        item = self.add(assigned_to=crew.pk).data
        self.assertEqual(item["assigned_name"], "free")

        self.client.force_authenticate(self.client_user)
        seen = self.client.get(self.url).data[0]
        self.assertIsNone(seen["assigned_to"])
        self.assertIsNone(seen["assigned_name"])

    def test_assignment_must_be_this_jobs_crew(self):
        """A booking that isn't crew for this job can't be assigned."""
        other = make_booking(self.client_user, make_creator("o@example.com"))
        self.assertEqual(self.add(assigned_to=other.pk).status_code, 400)
