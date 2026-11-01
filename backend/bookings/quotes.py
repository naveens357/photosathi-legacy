"""
Quote requests (D-063): one brief to two or three creators at once.

    GET  /api/v1/quotes/        my quote requests, newest first
    POST /api/v1/quotes/        send one ({"creators": [ids], "event_date",
                                "event_district", "event_location",
                                "details", "budget_npr"})
    GET  /api/v1/quotes/<id>/   one quote with every creator's answer

Each creator gets a normal booking request (so chat, notifications and
the booking page all work as usual) checked by the same
BookingCreateSerializer as a single request: listed creators only, free
that day, no duplicate open request. Accepting one price cancels the rest
(bookings/services.py `close_other_quotes`).
"""

from django.db import transaction
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.request import Request
from rest_framework.response import Response

from accounts.permissions import CanHire, require_verified_email
from config.limits import MAX_NPR
from notifications import events

from .models import Booking, QuoteRequest
from .serializers import BookingCreateSerializer

MIN_CREATORS = 2
MAX_CREATORS = 3


class QuoteInputSerializer(serializers.Serializer):
    """The brief and the creators to send it to."""

    creators = serializers.ListField(
        child=serializers.IntegerField(),
        min_length=MIN_CREATORS,
        max_length=MAX_CREATORS,
    )
    event_date = serializers.DateField()
    event_district = serializers.CharField(max_length=40)
    event_location = serializers.CharField(max_length=200)
    details = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    budget_npr = serializers.IntegerField(min_value=1, max_value=MAX_NPR)

    def validate_creators(self, value: list[int]) -> list[int]:
        """
        Two or three different creators.

        Raises:
            ValidationError: the same creator twice.
        """
        if len(set(value)) != len(value):
            raise serializers.ValidationError("Choose different creators.")
        return value


def answer_summary(booking: Booking) -> dict:
    """One creator's answer to a quote, for the comparison table."""
    creator = booking.creator
    return {
        "booking": booking.pk,
        "creator": creator.pk,
        "creator_name": creator.display_name,
        "avatar": creator.user.avatar.url if creator.user.avatar else None,
        "status": booking.status,
        "price_npr": booking.counter_price_npr,
        "note": booking.counter_note,
        "agreed_price_npr": booking.agreed_price_npr,
    }


def quote_summary(quote: QuoteRequest) -> dict:
    """A quote request with all its answers."""
    return {
        "id": quote.pk,
        "event_date": quote.event_date,
        "event_district": quote.event_district,
        "event_location": quote.event_location,
        "details": quote.details,
        "budget_npr": quote.budget_npr,
        "created_at": quote.created_at,
        "answers": [answer_summary(b) for b in quote.bookings.all()],
    }


class QuoteViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Send and compare quote requests (clients and studios, D-025)."""

    permission_classes = [CanHire]
    pagination_class = None  # A person has a handful of quotes.
    throttle_scope = None

    def get_queryset(self):
        """SECURITY: only the requester's own quotes; others get 404."""
        return QuoteRequest.objects.filter(client=self.request.user).prefetch_related(
            "bookings__creator__user"
        )

    def list(self, request: Request) -> Response:
        """My quote requests with their answers."""
        return Response([quote_summary(q) for q in self.get_queryset()])

    def retrieve(self, request: Request, pk=None) -> Response:
        """One quote request with its answers."""
        return Response(quote_summary(self.get_object()))

    def create(self, request: Request) -> Response:
        """
        Check every creator like a single booking request, then send all
        of them, or none.

        Returns:
            201 with the quote; 400 naming what's wrong, per creator where
            the problem is one creator's (busy that day, not bookable...).
        """
        require_verified_email(request.user)
        brief = QuoteInputSerializer(data=request.data)
        brief.is_valid(raise_exception=True)
        data = brief.validated_data
        checked, problems = [], {}
        for creator_id in data["creators"]:
            one = BookingCreateSerializer(
                data={
                    "creator": creator_id,
                    "event_date": data["event_date"],
                    "event_district": data["event_district"],
                    "event_location": data["event_location"],
                    "details": data.get("details", ""),
                    "offered_price_npr": data["budget_npr"],
                },
                context={"request": request},
            )
            if one.is_valid():
                checked.append(one)
            else:
                problems[str(creator_id)] = _first_error(one.errors)
        if problems:
            return Response({"creators": problems}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            quote = QuoteRequest.objects.create(
                client=request.user,
                event_date=data["event_date"],
                event_district=data["event_district"],
                event_location=data["event_location"],
                details=data.get("details", ""),
                budget_npr=data["budget_npr"],
            )
            bookings = [one.save(client=request.user, quote=quote) for one in checked]
        for booking in bookings:
            events.booking_requested(booking)  # D-060
        return Response(quote_summary(quote), status=status.HTTP_201_CREATED)


def _first_error(errors: dict) -> str:
    """The first message from a serializer's errors, for one creator."""
    for value in errors.values():
        if isinstance(value, list) and value:
            return str(value[0])
        if isinstance(value, dict):
            return _first_error(value)
        return str(value)
    return "This creator can't take the request."
