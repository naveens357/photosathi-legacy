"""Django app registration for the creators app."""

from django.apps import AppConfig


class CreatorsConfig(AppConfig):
    """Registers the creators app with Django."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "creators"
