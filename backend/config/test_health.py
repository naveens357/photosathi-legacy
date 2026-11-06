"""
Tests for the health check and the reconnect-safe settings (D-076).

Run inside Docker:
    docker compose exec backend python manage.py test config
"""

from unittest import mock

from django.urls import reverse
from rest_framework.test import APITestCase


class HealthTests(APITestCase):
    """GET /api/v1/health/ for Docker and uptime monitors."""

    def test_healthy(self):
        """Database and cache reachable: 200 for anyone, no sign-in."""
        response = self.client.get(reverse("health"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data, {"status": "ok", "database": "ok", "cache": "ok"}
        )

    def test_cache_down_is_503(self):
        """A failing part answers 503 and names it, without error details."""
        with mock.patch("config.health.cache.set", side_effect=OSError("refused")):
            response = self.client.get(reverse("health"))
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["cache"], "down")
        self.assertNotIn("refused", str(response.data))
