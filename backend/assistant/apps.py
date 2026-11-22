"""Django app config for the assistant features (D-077)."""

from django.apps import AppConfig


class AssistantConfig(AppConfig):
    """Plain-language search, recommendations and team suggestions."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "assistant"
