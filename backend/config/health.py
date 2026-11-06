"""
Health check for Docker and uptime monitors (D-076).

GET /api/v1/health/ answers 200 when the API can reach both the database
and the cache (Redis in production), and 503 naming what failed when it
can't. Docker uses it to restart a stuck backend and to hold Nginx back
until the API is ready; a free uptime monitor (e.g. UptimeRobot) can call
it to send an alert when the site goes down.

It is public, unthrottled and shows nothing private: only "ok" or
"down" for each part, never an error message that could leak details.
"""

from django.core.cache import cache
from django.db import connection
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    """Readiness: can the API serve requests right now?"""

    permission_classes = [AllowAny]
    authentication_classes = []
    # Monitors call it every few seconds; it must never be rate limited.
    throttle_classes = []

    def get(self, request: Request) -> Response:
        """
        Check the database and the cache.

        Returns:
            200 {"status": "ok", ...} or 503 {"status": "down", ...}.
        """
        checks = {"database": "ok", "cache": "ok"}
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except Exception:  # Any failure means "not ready", whatever it is.
            checks["database"] = "down"
        try:
            cache.set("health-check", "1", 10)
            if cache.get("health-check") != "1":
                checks["cache"] = "down"
        except Exception:
            checks["cache"] = "down"
        healthy = all(value == "ok" for value in checks.values())
        return Response(
            {"status": "ok" if healthy else "down", **checks},
            status=200 if healthy else 503,
        )
