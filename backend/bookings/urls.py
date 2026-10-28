"""Booking routes, mounted at `/api/v1/` (see views.py for the list)."""

from rest_framework.routers import DefaultRouter

from .views import BookingViewSet, DeliverableViewSet, PaymentViewSet

router = DefaultRouter()
router.register("bookings", BookingViewSet, basename="booking")
router.register("payments", PaymentViewSet, basename="payment")
router.register("deliverables", DeliverableViewSet, basename="deliverable")

urlpatterns = router.urls
