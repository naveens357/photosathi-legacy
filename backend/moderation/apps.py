"""Django app registration for the moderation app."""

from django.apps import AppConfig


class ModerationConfig(AppConfig):
    """Registers the moderation app with Django."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "moderation"
