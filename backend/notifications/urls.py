"""Notification routes, mounted at `/api/v1/` (D-060)."""

from django.urls import path

from .views import MarkOneReadView, MarkReadView, NotificationListView

urlpatterns = [
    path("notifications/", NotificationListView.as_view(), name="notifications"),
    path("notifications/read/", MarkReadView.as_view(), name="notifications-read"),
    path(
        "notifications/<int:pk>/read/",
        MarkOneReadView.as_view(),
        name="notification-read",
    ),
]
