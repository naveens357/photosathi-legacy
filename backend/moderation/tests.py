"""
Tests for reports (D-020).

Run inside Docker:
    docker compose run --rm backend python manage.py test
"""

from django.urls import reverse
from rest_framework.test import APITestCase

from accounts.models import User
from creators.models import CreatorProfile

from .models import Report


class ReportTests(APITestCase):
    """POST /api/v1/reports/."""

    def setUp(self):
        """A signed-in client and a creator to report."""
        self.reporter = User.objects.create_user("r@example.com")
        creator = User.objects.create_user("c@example.com", role="creator")
        self.profile = CreatorProfile.objects.create(user=creator)
        self.url = reverse("report-create")

    def test_signed_in_user_reports_creator(self):
        """The report is saved as Open with the reporter recorded."""
        self.client.force_authenticate(self.reporter)
        response = self.client.post(
            self.url,
            {"creator": self.profile.pk, "reason": "fake", "status": "resolved"},
        )
        self.assertEqual(response.status_code, 201, response.data)
        report = Report.objects.get()
        self.assertEqual(report.reporter, self.reporter)
        # SECURITY: the reporter can't close their own report.
        self.assertEqual(report.status, Report.Status.OPEN)

    def test_needs_exactly_one_target(self):
        """Neither target is a 400."""
        self.client.force_authenticate(self.reporter)
        response = self.client.post(self.url, {"reason": "scam"})
        self.assertEqual(response.status_code, 400)

    def test_anonymous_cannot_report(self):
        """Reports need an account so abuse can be traced."""
        response = self.client.post(
            self.url, {"creator": self.profile.pk, "reason": "fake"}
        )
        self.assertEqual(response.status_code, 401)
