"""
Business manager API (D-078), mounted at `/api/v1/business/`.

    GET            summary/              overview: money, jobs, tasks, stock
    GET POST       jobs/                 jobs (app bookings appear by themselves)
    GET PATCH DEL  jobs/<id>/            one job, with crew, tasks, stock and money
    CRUD           assignments/          team members on jobs, with fees
    CRUD           tasks/                tasks and deliverables
    CRUD           money/                money in and out entered by hand
    GET            ledger/               every money line, app payments included
    CRUD           stock/                stock items
    POST           stock/<id>/move/      buy, use on a job, or correct stock
    GET            stock/<id>/history/   an item's movements
    GET            team/                 staff earnings and pay (studios)
    PUT            team/<member id>/pay/ set how a member is paid
    POST           payroll/              record a month's salaries ({"month"})
    GET            my-tasks/             tasks assigned to me by studios
    PATCH          my-tasks/<id>/        change my task's status

SECURITY: all but my-tasks are for the signed-in creator's own business
only (IsCreator, and every query filtered by owner). my-tasks shows a
member only the tasks given to them, and lets them change only the status.
"""

import re

from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsCreator
from bookings.models import Booking
from creators.models import StudioMember
from creators.views import my_profile

from .models import Assignment, Job, MemberPay, StockItem, Task, Transaction
from .serializers import (
    AssignmentSerializer,
    JobSerializer,
    MemberPaySerializer,
    MyTaskSerializer,
    StockItemSerializer,
    StockMovementSerializer,
    StockMoveSerializer,
    TaskSerializer,
    TransactionSerializer,
)
from .services import (
    WORKING_MEMBERS,
    block_calendar,
    money_lines,
    move_stock,
    run_payroll,
    staff_report,
    summary,
    sync_app_jobs,
)


class OwnerMixin:
    """The signed-in creator's own records only."""

    permission_classes = [IsCreator]

    def owner(self):
        """The creator profile whose business this is."""
        if not hasattr(self, "_owner"):
            self._owner = my_profile(self.request)
        return self._owner

    def get_serializer_context(self):
        """Serializers check links against this owner."""
        return {**super().get_serializer_context(), "owner": self.owner()}


class SummaryView(OwnerMixin, APIView):
    """GET business/summary/ : the overview page."""

    def get(self, request: Request) -> Response:
        """See services.summary."""
        return Response(summary(self.owner(), timezone.localdate()))


class JobViewSet(OwnerMixin, viewsets.ModelViewSet):
    """Jobs from the app and outside it."""

    serializer_class = JobSerializer

    def get_queryset(self):
        """SECURITY: the owner's jobs, with what the money summary reads."""
        queryset = (
            Job.objects.filter(owner=self.owner())
            .select_related("category", "booking")
            .prefetch_related(
                "assignments",
                "transactions",
                "stock_used",
                "booking__payments",
                Prefetch(
                    "booking__crew_bookings",
                    queryset=Booking.objects.only(
                        "status", "agreed_price_npr", "for_booking"
                    ),
                ),
            )
        )
        status = self.request.query_params.get("status")
        if status in Job.Status.values:
            queryset = queryset.filter(status=status)
        source = self.request.query_params.get("source")
        if source == "app":
            queryset = queryset.filter(booking__isnull=False)
        elif source == "outside":
            queryset = queryset.filter(booking__isnull=True)
        return queryset

    def list(self, request: Request, *args, **kwargs) -> Response:
        """App bookings are turned into jobs first, so the list is complete."""
        sync_app_jobs(self.owner())
        return super().list(request, *args, **kwargs)

    def perform_create(self, serializer) -> None:
        """New jobs are outside jobs; they block the calendar once confirmed."""
        job = serializer.save(owner=self.owner())
        block_calendar(job, timezone.localdate())

    def perform_update(self, serializer) -> None:
        """Moving or cancelling a job frees or blocks its days."""
        job = serializer.save()
        block_calendar(job, timezone.localdate())

    def perform_destroy(self, job: Job) -> None:
        """App jobs follow their booking and can't be deleted here."""
        if job.booking_id:
            raise ValidationError(
                {
                    "booking": "This job comes from a PhotoSathi booking "
                    "and stays with it."
                }
            )
        job.delete()

    def retrieve(self, request: Request, *args, **kwargs) -> Response:
        """One job with its crew, tasks, stock used and money lines."""
        job = self.get_object()
        context = self.get_serializer_context()
        return Response(
            {
                **JobSerializer(job, context=context).data,
                "assignments": AssignmentSerializer(
                    job.assignments.select_related("member__creator"),
                    many=True,
                    context=context,
                ).data,
                "tasks": TaskSerializer(
                    job.tasks.select_related("assignee__creator"),
                    many=True,
                    context=context,
                ).data,
                "stock_used": StockMovementSerializer(
                    job.stock_used.select_related("item"), many=True
                ).data,
                "transactions": TransactionSerializer(
                    job.transactions.select_related("member__creator"),
                    many=True,
                    context=context,
                ).data,
            }
        )


class AssignmentViewSet(OwnerMixin, viewsets.ModelViewSet):
    """Team members on jobs."""

    serializer_class = AssignmentSerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        """SECURITY: assignments on the owner's jobs only."""
        return Assignment.objects.filter(job__owner=self.owner()).select_related(
            "member__creator"
        )


class TaskViewSet(OwnerMixin, viewsets.ModelViewSet):
    """Tasks and deliverables."""

    serializer_class = TaskSerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        """SECURITY: the owner's tasks, optionally filtered."""
        queryset = Task.objects.filter(owner=self.owner()).select_related(
            "job", "assignee__creator"
        )
        params = self.request.query_params
        if params.get("status") in Task.Status.values:
            queryset = queryset.filter(status=params["status"])
        if params.get("kind") in Task.Kind.values:
            queryset = queryset.filter(kind=params["kind"])
        if params.get("job", "").isdigit():
            queryset = queryset.filter(job_id=params["job"])
        return queryset

    def perform_create(self, serializer) -> None:
        """Owned by the signed-in creator."""
        save_task(serializer, owner=self.owner())

    def perform_update(self, serializer) -> None:
        """Keeps done_at in step with the status."""
        save_task(serializer)


def save_task(serializer, **extra) -> Task:
    """Save a task, stamping when it was finished (and clearing if reopened)."""
    status = serializer.validated_data.get("status")
    if status == Task.Status.DONE:
        extra["done_at"] = timezone.now()
    elif status is not None:
        extra["done_at"] = None
    return serializer.save(**extra)


class TransactionViewSet(OwnerMixin, viewsets.ModelViewSet):
    """Money in and out entered by hand."""

    serializer_class = TransactionSerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        """SECURITY: the owner's own books."""
        return Transaction.objects.filter(owner=self.owner()).select_related(
            "job", "member__creator"
        )

    def perform_create(self, serializer) -> None:
        """Owned by, and recorded by, the signed-in creator."""
        serializer.save(owner=self.owner(), created_by=self.request.user)


class LedgerView(OwnerMixin, APIView):
    """GET business/ledger/ : every money line, newest first."""

    def get(self, request: Request) -> Response:
        """Hand-entered lines and payments recorded on bookings together."""
        return Response(money_lines(self.owner())[:500])


class StockViewSet(OwnerMixin, viewsets.ModelViewSet):
    """Stock items, with buy / use / correct movements."""

    serializer_class = StockItemSerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        """SECURITY: the owner's stock only."""
        return StockItem.objects.filter(owner=self.owner())

    def perform_create(self, serializer) -> None:
        """Owned by the signed-in creator."""
        serializer.save(owner=self.owner())

    @action(detail=True, methods=["post"])
    def move(self, request: Request, pk=None) -> Response:
        """Buy, use on a job, or correct; returns the updated item."""
        item = self.get_object()
        data = StockMoveSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        data.is_valid(raise_exception=True)
        move_stock(item, data.validated_data, request.user, timezone.localdate())
        item.refresh_from_db()
        return Response(
            StockItemSerializer(item, context=self.get_serializer_context()).data
        )

    @action(detail=True, methods=["get"])
    def history(self, request: Request, pk=None) -> Response:
        """The item's movements, newest first."""
        item = self.get_object()
        return Response(
            StockMovementSerializer(
                item.movements.select_related("job")[:200], many=True
            ).data
        )


class TeamView(OwnerMixin, APIView):
    """GET business/team/ : what each member earned and was paid."""

    def get(self, request: Request) -> Response:
        """See services.staff_report; `?year=` picks another year."""
        year = request.query_params.get("year", "")
        return Response(
            staff_report(
                self.owner(),
                timezone.localdate(),
                int(year) if year.isdigit() and 2000 <= int(year) <= 2100 else None,
            )
        )


class MemberPayView(OwnerMixin, APIView):
    """PUT business/team/<member id>/pay/ : how one member is paid."""

    def put(self, request: Request, member_id: int) -> Response:
        """
        Raises:
            Http404: not a working member of the owner's team.
        """
        member = get_object_or_404(
            StudioMember, pk=member_id, studio=self.owner(), status__in=WORKING_MEMBERS
        )
        pay, _ = MemberPay.objects.get_or_create(member=member)
        serializer = MemberPaySerializer(pay, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class PayrollView(OwnerMixin, APIView):
    """POST business/payroll/ {"month": "YYYY-MM"} : record salaries."""

    def post(self, request: Request) -> Response:
        """
        Returns:
            {"created": n}; salaries already recorded for that month are
            skipped, so pressing twice never pays twice.
        """
        month = str(request.data.get("month", ""))
        if not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", month):
            raise ValidationError({"month": "Choose a month."})
        today = timezone.localdate()
        if month > f"{today.year:04d}-{today.month:02d}":
            raise ValidationError(
                {"month": "Salaries can't be paid for a future month."}
            )
        created = run_payroll(self.owner(), month, today, request.user)
        return Response({"created": created})


class MyTaskViewSet(
    mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet
):
    """Tasks studios gave the signed-in person (D-078)."""

    serializer_class = MyTaskSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "head", "options"]
    pagination_class = None

    def get_queryset(self):
        """
        SECURITY: only tasks assigned to this person through an accepted
        studio membership; everyone else's are invisible.
        """
        return Task.objects.filter(
            assignee__creator__user=self.request.user,
            assignee__status=StudioMember.Status.ACTIVE,
        ).select_related("owner", "job")

    def perform_update(self, serializer) -> None:
        """Only the status changes; done_at follows it."""
        save_task(serializer)
