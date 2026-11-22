"""Routes for the business manager (D-078); see views.py."""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    AssignmentViewSet,
    ClientViewSet,
    DocumentViewSet,
    FollowUpSettingsView,
    JobViewSet,
    LedgerView,
    MemberPayView,
    MyTaskViewSet,
    PayrollView,
    PublicDocumentPdfView,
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
# D-079: the CRM.
router.register("business/clients", ClientViewSet, basename="business-client")
router.register("business/documents", DocumentViewSet, basename="business-document")

urlpatterns = [
    path(
        "business/documents/pdf/<str:token>/",
        PublicDocumentPdfView.as_view(),
        name="business-document-public-pdf",
    ),
    path(
        "business/follow-ups/",
        FollowUpSettingsView.as_view(),
        name="business-follow-ups",
    ),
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
