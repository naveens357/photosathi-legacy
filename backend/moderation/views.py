"""
API view for reports.

    POST /api/v1/reports/   any signed-in user reports a creator or review,
                            or a problem with their own booking (D-062)
"""

from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from .serializers import ReportSerializer


class CreateReportView(generics.CreateAPIView):
    """Submit a report; it lands in the admin's queue as Open."""

    throttle_scope = "reports"  # D-051: stops report spam.

    serializer_class = ReportSerializer
    # Signed-in only, so reports can be traced and abuse of the report
    # button itself can be dealt with.
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer) -> None:
        """Record who sent the report."""
        serializer.save(reporter=self.request.user)
