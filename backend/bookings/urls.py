"""Booking routes, mounted at `/api/v1/` (see views.py for the list)."""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .quotes import QuoteViewSet
from .views import (
    AvailabilityView,
    BookingViewSet,
    DeliverableViewSet,
    InsightsView,
    MyBusyDateViewSet,
    PaymentViewSet,
)

router = DefaultRouter()
router.register("bookings", BookingViewSet, basename="booking")
router.register("quotes", QuoteViewSet, basename="quote")
router.register("payments", PaymentViewSet, basename="payment")
router.register("deliverables", DeliverableViewSet, basename="deliverable")
router.register("creators/me/busy-dates", MyBusyDateViewSet, basename="my-busy-date")

urlpatterns = [
    path("insights/", InsightsView.as_view(), name="insights"),
    path(
        "creators/<int:pk>/availability/",
        AvailabilityView.as_view(),
        name="creator-availability",
    ),
] + router.urls
