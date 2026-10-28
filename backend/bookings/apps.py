"""Django app registration for the bookings app."""

from django.apps import AppConfig


class BookingsConfig(AppConfig):
    """Registers the bookings app with Django."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "bookings"
