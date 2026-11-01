"""
API views for bookings, payment records and deliverables.

    GET  /api/v1/bookings/                    my bookings (as hirer or creator)
    POST /api/v1/bookings/                    request a booking (clients, studios)
    GET  /api/v1/bookings/money/              totals owed to me and by me (D-026)
    GET  /api/v1/bookings/<id>/               one of my bookings
    POST /api/v1/bookings/<id>/<action>/      accept, decline, counter,
                                              accept_counter, decline_counter,
                                              cancel, deliver, complete
    GET/POST /api/v1/bookings/<id>/payments/      payment records
    GET/POST /api/v1/bookings/<id>/deliverables/  deliverables
    POST   /api/v1/payments/<id>/confirm/     other side confirms a payment
    DELETE /api/v1/payments/<id>/             remove own unconfirmed record
    PATCH/DELETE /api/v1/deliverables/<id>/   creator edits or removes
    POST   /api/v1/deliverables/<id>/move/    change status ({"status", "feedback"})
    GET    /api/v1/insights/                  business insights (D-027)
    GET    /api/v1/insights/?export=csv       payment ledger as CSV
    GET/POST/DELETE /api/v1/creators/me/busy-dates/  own busy days (D-037)
    GET    /api/v1/creators/<id>/availability/       public unavailable days
"""

from datetime import date

from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanHire, IsCreator, require_verified_email
from creators.views import my_profile, public_profiles
from notifications import events
from notifications.models import Notification
from notifications.services import mark_read

from .availability import date_range, unavailable_dates
from .insights import build_insights, ledger_csv
from .models import Booking, BusyDate, Deliverable, Payment
from .progress import (
    MONEY_STATUSES,
    confirm_payment,
    delete_payment,
    move_deliverable,
    payment_totals,
    record_payment,
    require_provider,
    validate_assignment,
)
from .serializers import (
    BookingCreateSerializer,
    BookingSerializer,
    BusyDateSerializer,
    DeliverableSerializer,
    PaymentSerializer,
    person_name,
)
from .services import perform_action


def my_bookings(user):
    """
    SECURITY: bookings where `user` is the hirer or the creator.

    Anyone else gets a 404, so booking ids can't be probed.
    """
    return Booking.objects.filter(Q(client=user) | Q(creator__user=user))


class BookingViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    """List, view, request and move bookings through their states."""

    permission_classes = [IsAuthenticated]

    def get_throttles(self):
        """New booking requests are rate limited per person (D-051)."""
        self.throttle_scope = "bookings" if self.action == "create" else None
        return super().get_throttles()

    def get_queryset(self):
        """
        SECURITY: only bookings where the user is the client or the creator.

        Anyone else gets a 404, so booking ids can't be probed.
        """
        queryset = (
            my_bookings(self.request.user)
            .select_related(
                "client__creator_profile",
                "creator__user",
                "package",
                "review",
                "project",
                "for_booking__client",
                "for_booking__creator",
            )
            .prefetch_related(
                "payments", "deliverables", "crew_bookings__creator__user"
            )
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

    def get_permissions(self):
        """SECURITY: only clients and studios may request a booking (D-025)."""
        if self.action == "create":
            return [CanHire()]
        return super().get_permissions()

    def get_serializer_class(self):
        """Use the input serializer for create, the full one otherwise."""
        return BookingCreateSerializer if self.action == "create" else BookingSerializer

    def create(self, request: Request, *args, **kwargs) -> Response:
        """
        Request a booking and return it in full (with actions).

        Returns:
            201 with the booking; 400 on invalid input; 403 until the
            client's email is confirmed (D-053).
        """
        require_verified_email(request.user)
        serializer = BookingCreateSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        booking = serializer.save(client=request.user)
        events.booking_requested(booking)  # D-060
        output = BookingSerializer(booking, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)

    def retrieve(self, request: Request, *args, **kwargs) -> Response:
        """One booking; opening it marks its notifications read (D-060)."""
        response = super().retrieve(request, *args, **kwargs)
        mark_read(request.user, Notification.Target.BOOKING, int(kwargs["pk"]))
        return response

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

    @action(detail=True, methods=["get", "post"])
    def payments(self, request: Request, pk=None) -> Response:
        """
        GET: payment records and totals. POST: record a payment
        (`amount_npr`, `method`, `paid_on`, `note`) (D-026).
        """
        booking = self.get_object()
        if request.method == "POST":
            payment = record_payment(booking, request.user, request.data)
            data = PaymentSerializer(payment, context={"request": request}).data
            return Response(data, status=status.HTTP_201_CREATED)
        records = PaymentSerializer(
            booking.payments.select_related("recorded_by__creator_profile"),
            many=True,
            context={"request": request},
        ).data
        return Response({"totals": payment_totals(booking), "payments": records})

    @action(detail=True, methods=["get", "post"])
    def deliverables(self, request: Request, pk=None) -> Response:
        """
        GET: the booking's deliverables. POST: the creator adds one
        (`title`, optional `due_date`, `assigned_to`) (D-026).
        """
        booking = self.get_object()
        if request.method == "POST":
            require_provider(booking, request.user)
            serializer = DeliverableSerializer(
                data=request.data, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            validate_assignment(booking, serializer.validated_data.get("assigned_to"))
            deliverable = serializer.save(booking=booking)
            data = DeliverableSerializer(deliverable, context={"request": request}).data
            return Response(data, status=status.HTTP_201_CREATED)
        items = booking.deliverables.select_related("assigned_to__creator__user")
        return Response(
            DeliverableSerializer(items, many=True, context={"request": request}).data
        )

    @action(detail=False, methods=["get"])
    def money(self, request: Request) -> Response:
        """
        Totals across all confirmed bookings (D-026).

        `incoming`: bookings where the user is the creator (money owed to
        them). `outgoing`: bookings where the user is the hirer, e.g. a
        studio paying its freelancers. Only agreed bookings count.
        """
        user = request.user
        bookings = (
            my_bookings(user)
            .filter(status__in=MONEY_STATUSES)
            .select_related("client__creator_profile", "creator__user")
            .prefetch_related("payments")
        )
        summary = {
            side: {"agreed": 0, "paid": 0, "balance": 0, "bookings": []}
            for side in ("incoming", "outgoing")
        }
        for booking in bookings:
            side = "incoming" if booking.creator.user_id == user.pk else "outgoing"
            totals = payment_totals(booking)
            summary[side]["agreed"] += totals["agreed"] or 0
            summary[side]["paid"] += totals["paid"]
            summary[side]["balance"] += totals["balance"] or 0
            summary[side]["bookings"].append(
                {
                    "id": booking.pk,
                    "with": (
                        person_name(booking.client)
                        if side == "incoming"
                        else booking.creator.display_name
                    ),
                    "event_date": booking.event_date,
                    "status": booking.status,
                    **totals,
                }
            )
        return Response(summary)


class PaymentViewSet(mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Confirm or remove a single payment record (D-026)."""

    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """SECURITY: only payments on the user's own bookings."""
        return Payment.objects.filter(
            booking__in=my_bookings(self.request.user)
        ).select_related("booking__creator")

    def perform_destroy(self, payment: Payment) -> None:
        """Only the recorder, and only before it is confirmed."""
        delete_payment(payment, self.request.user)

    @action(detail=True, methods=["post"])
    def confirm(self, request: Request, pk=None) -> Response:
        """The other side agrees the payment was made."""
        payment = confirm_payment(self.get_object(), request.user)
        return Response(PaymentSerializer(payment, context={"request": request}).data)


class DeliverableViewSet(
    mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    """Edit, remove or move a single deliverable (D-026)."""

    serializer_class = DeliverableSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["patch", "delete", "post", "options"]

    def get_queryset(self):
        """SECURITY: only deliverables on the user's own bookings."""
        return Deliverable.objects.filter(
            booking__in=my_bookings(self.request.user)
        ).select_related("booking__creator", "assigned_to__creator__user")

    def perform_update(self, serializer) -> None:
        """Only the creator edits title, due date or assignment."""
        deliverable = serializer.instance
        require_provider(deliverable.booking, self.request.user)
        if "assigned_to" in serializer.validated_data:
            validate_assignment(
                deliverable.booking, serializer.validated_data["assigned_to"]
            )
        serializer.save()

    def perform_destroy(self, deliverable: Deliverable) -> None:
        """Only the creator removes deliverables."""
        require_provider(deliverable.booking, self.request.user)
        deliverable.delete()

    @action(detail=True, methods=["post"])
    def move(self, request: Request, pk=None) -> Response:
        """Change status, e.g. creator -> in_review, hirer -> approved."""
        deliverable = move_deliverable(
            self.get_object(),
            request.user,
            str(request.data.get("status", "")),
            str(request.data.get("feedback", "")),
        )
        return Response(
            DeliverableSerializer(deliverable, context={"request": request}).data
        )


class InsightsView(APIView):
    """
    GET /api/v1/insights/ : business figures for the signed-in user (D-027).

    GET /api/v1/insights/?export=csv returns the payment ledger as a CSV
    download instead.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> HttpResponse | Response:
        """Return insights JSON, or the ledger CSV when asked for."""
        if request.query_params.get("export") == "csv":
            response = HttpResponse(ledger_csv(request.user), content_type="text/csv")
            response["Content-Disposition"] = (
                'attachment; filename="photosathi-payments.csv"'
            )
            return response
        return Response(build_insights(request.user))


class MyBusyDateViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """
    The signed-in creator's busy days (D-037).

        GET    /api/v1/creators/me/busy-dates/       today onwards
        POST   /api/v1/creators/me/busy-dates/       {"date", "note"}
        DELETE /api/v1/creators/me/busy-dates/<id>/  free the day again
    """

    serializer_class = BusyDateSerializer
    permission_classes = [IsCreator]  # SECURITY: creators only.
    pagination_class = None  # At most a few months of days.

    def get_queryset(self):
        """SECURITY: only the requesting creator's own days."""
        return BusyDate.objects.filter(
            creator=my_profile(self.request), date__gte=timezone.localdate()
        )

    def perform_create(self, serializer) -> None:
        """Mark a day busy; marking the same day twice is refused."""
        creator = my_profile(self.request)
        day = serializer.validated_data["date"]
        if BusyDate.objects.filter(creator=creator, date=day).exists():
            raise ValidationError({"date": "This day is already marked busy."})
        serializer.save(creator=creator)

    def get_destroy_queryset(self):
        """Past days may be removed too, so use all of the creator's days."""
        return BusyDate.objects.filter(creator=my_profile(self.request))

    def get_object(self) -> BusyDate:
        """Look up within the creator's own days only (any date)."""
        return get_object_or_404(self.get_destroy_queryset(), pk=self.kwargs["pk"])


class AvailabilityView(APIView):
    """
    GET /api/v1/creators/<id>/availability/?from=YYYY-MM-DD&days=90

    Public list of a creator's unavailable days (D-037): busy marks and
    confirmed bookings, without saying which is which. Defaults to 90
    days from today; at most 120.
    """

    permission_classes = [AllowAny]

    def get(self, request: Request, pk: int) -> Response:
        """Unavailable days in the requested window."""
        creator = get_object_or_404(public_profiles(), pk=pk)
        try:
            start = date.fromisoformat(request.query_params.get("from", ""))
        except ValueError:
            start = timezone.localdate()
        try:
            days = int(request.query_params.get("days", 90))
        except ValueError:
            days = 90
        start, end = date_range(start, days)
        return Response(
            {
                "from": start,
                "to": end,
                "unavailable": unavailable_dates(creator, start, end),
            }
        )
