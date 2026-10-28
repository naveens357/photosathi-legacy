"""Booking routes, mounted at `/api/v1/` (see views.py for the list)."""

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import BookingViewSet, DeliverableViewSet, InsightsView, PaymentViewSet

router = DefaultRouter()
router.register("bookings", BookingViewSet, basename="booking")
router.register("payments", PaymentViewSet, basename="payment")
router.register("deliverables", DeliverableViewSet, basename="deliverable")

urlpatterns = [
    path("insights/", InsightsView.as_view(), name="insights"),
] + router.urls
