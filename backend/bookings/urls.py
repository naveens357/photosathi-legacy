"""Booking routes, mounted at `/api/v1/` (see views.py for the list)."""

from rest_framework.routers import DefaultRouter

from .views import BookingViewSet

router = DefaultRouter()
router.register("bookings", BookingViewSet, basename="booking")

urlpatterns = router.urls
