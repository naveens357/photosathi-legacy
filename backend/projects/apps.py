"""App config for projects and their group chat (D-044)."""

from django.apps import AppConfig


class ProjectsConfig(AppConfig):
    """Projects: a hirer's brief, its team and the team's group chat."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "projects"
