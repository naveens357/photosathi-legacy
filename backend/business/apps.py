"""Django app config for the business manager (D-078)."""

from django.apps import AppConfig


class BusinessConfig(AppConfig):
    """Jobs, tasks, money, staff pay and stock for creators and studios."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "business"
