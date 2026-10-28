"""Django app registration for the chat app."""

from django.apps import AppConfig


class ChatConfig(AppConfig):
    """Registers the chat app with Django."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "chat"
