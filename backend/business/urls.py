"""Routes for the business manager (D-078); see views.py."""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    AssignmentViewSet,
    JobViewSet,
    LedgerView,
    MemberPayView,
    MyTaskViewSet,
    PayrollView,
    StockViewSet,
    SummaryView,
    TaskViewSet,
    TeamView,
    TransactionViewSet,
)

router = DefaultRouter()
router.register("business/jobs", JobViewSet, basename="business-job")
router.register(
    "business/assignments", AssignmentViewSet, basename="business-assignment"
)
router.register("business/tasks", TaskViewSet, basename="business-task")
router.register("business/money", TransactionViewSet, basename="business-money")
router.register("business/stock", StockViewSet, basename="business-stock")
router.register("business/my-tasks", MyTaskViewSet, basename="business-my-task")

urlpatterns = [
    path("business/summary/", SummaryView.as_view(), name="business-summary"),
    path("business/ledger/", LedgerView.as_view(), name="business-ledger"),
    path("business/team/", TeamView.as_view(), name="business-team"),
    path(
        "business/team/<int:member_id>/pay/",
        MemberPayView.as_view(),
        name="business-member-pay",
    ),
    path("business/payroll/", PayrollView.as_view(), name="business-payroll"),
    *router.urls,
]
