"""Review routes, mounted at `/api/v1/` (see views.py for the list)."""

from django.urls import path

from .views import CreateReviewView, CreatorReviewListView

urlpatterns = [
    path(
        "bookings/<int:booking_id>/review/",
        CreateReviewView.as_view(),
        name="booking-review",
    ),
    path(
        "creators/<int:creator_id>/reviews/",
        CreatorReviewListView.as_view(),
        name="creator-reviews",
    ),
]
