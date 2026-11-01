"""
API views for reviews.

    POST /api/v1/bookings/<id>/review/   the booking's client reviews it
    GET  /api/v1/creators/<id>/reviews/  a creator's reviews (public)
"""

from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from bookings.models import Booking
from notifications import events

from .models import Review
from .serializers import ReviewSerializer


class CreateReviewView(generics.CreateAPIView):
    """Leave the one review allowed for a completed booking (D-009)."""

    serializer_class = ReviewSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request: Request, booking_id: int) -> Response:
        """
        Check every D-009 rule, then save the review.

        Returns:
            201 with the review.

        Raises:
            Http404: no such booking.
            PermissionDenied: the user is not the booking's client.
            ValidationError: not completed yet, or already reviewed.
        """
        booking = get_object_or_404(Booking, pk=booking_id)
        # SECURITY: only the booking's own client may review it, so nobody
        # can review a creator they never actually hired.
        if booking.client_id != request.user.pk:
            raise PermissionDenied("Only the client of this booking can review it.")
        if booking.status != Booking.Status.COMPLETED:
            raise ValidationError(
                "You can review once you've confirmed the work was delivered."
            )
        if Review.objects.filter(booking=booking).exists():
            raise ValidationError("This booking has already been reviewed.")

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review = serializer.save(
            booking=booking, creator=booking.creator, client=request.user
        )
        events.review_received(review)  # D-060
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class CreatorReviewListView(generics.ListAPIView):
    """Public list of a creator's reviews, newest first."""

    serializer_class = ReviewSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        """Reviews of the creator in the URL."""
        return Review.objects.filter(
            creator_id=self.kwargs["creator_id"]
        ).select_related("client", "booking__package")
