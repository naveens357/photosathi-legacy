"""
API views for bookings.

    GET  /api/v1/bookings/                 my bookings (as client or creator)
    POST /api/v1/bookings/                 request a booking (clients only)
    GET  /api/v1/bookings/<id>/            one of my bookings
    POST /api/v1/bookings/<id>/<action>/   accept, decline, counter,
                                           accept_counter, decline_counter,
                                           cancel, deliver, complete
"""

from django.db.models import Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from accounts.permissions import IsClient

from .models import Booking
from .serializers import BookingCreateSerializer, BookingSerializer
from .services import perform_action


class BookingViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    """List, view, request and move bookings through their states."""

    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """
        SECURITY: only bookings where the user is the client or the creator.

        Anyone else gets a 404, so booking ids can't be probed.
        """
        user = self.request.user
        queryset = Booking.objects.filter(
            Q(client=user) | Q(creator__user=user)
        ).select_related("client", "creator__user", "package", "review")
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

    def get_permissions(self):
        """SECURITY: only Clients may request a booking."""
        if self.action == "create":
            return [IsClient()]
        return super().get_permissions()

    def get_serializer_class(self):
        """Use the input serializer for create, the full one otherwise."""
        return BookingCreateSerializer if self.action == "create" else BookingSerializer

    def create(self, request: Request, *args, **kwargs) -> Response:
        """
        Request a booking and return it in full (with actions).

        Returns:
            201 with the booking; 400 on invalid input.
        """
        serializer = BookingCreateSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        booking = serializer.save(client=request.user)
        output = BookingSerializer(booking, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)

    def _act(self, request: Request, pk: str, name: str) -> Response:
        """Run one state-machine action and return the updated booking."""
        # get_object() first, so non-parties get 404 rather than 403.
        booking = self.get_object()
        booking = perform_action(booking.pk, name, request.user, request.data)
        booking = self.get_queryset().get(pk=booking.pk)
        return Response(BookingSerializer(booking, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        """Creator accepts the client's offer."""
        return self._act(request, pk, "accept")

    @action(detail=True, methods=["post"])
    def decline(self, request, pk=None):
        """Creator declines the request."""
        return self._act(request, pk, "decline")

    @action(detail=True, methods=["post"])
    def counter(self, request, pk=None):
        """Creator proposes another price (`counter_price_npr`)."""
        return self._act(request, pk, "counter")

    @action(detail=True, methods=["post"])
    def accept_counter(self, request, pk=None):
        """Client accepts the creator's counter-offer."""
        return self._act(request, pk, "accept_counter")

    @action(detail=True, methods=["post"])
    def decline_counter(self, request, pk=None):
        """Client declines the creator's counter-offer."""
        return self._act(request, pk, "decline_counter")

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Either side cancels before the work is delivered."""
        return self._act(request, pk, "cancel")

    @action(detail=True, methods=["post"])
    def deliver(self, request, pk=None):
        """Creator shares the finished work as a cloud link (D-007)."""
        return self._act(request, pk, "deliver")

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        """Client confirms they received the work."""
        return self._act(request, pk, "complete")
