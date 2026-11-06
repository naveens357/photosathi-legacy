"""Serializers for projects and their group chat (D-044)."""

from django.utils import timezone
from rest_framework import serializers

from config.limits import MAX_NPR, latest_date

from .models import Project
from .services import (
    HIRED,
    INVITED,
    message_payload,
    role_in_project,
    sender_name,
    unread_count,
)


class ProjectSerializer(serializers.ModelSerializer):
    """
    A project with its team, as the signed-in person may see it.

    SECURITY: the team shows names, project roles and booking status only;
    prices stay on each person's own booking, so hires never see what the
    others are paid.
    """

    owner = serializers.SerializerMethodField()
    my_role = serializers.SerializerMethodField()
    team = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "id",
            "title",
            "brief",
            "shoot_date",
            "district",
            "location",
            "budget_npr",
            "status",
            "owner",
            "my_role",
            "team",
            "unread_count",
            "last_message",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "status", "created_at", "updated_at"]

    def _viewer(self):
        """The signed-in user."""
        return self.context["request"].user

    def get_owner(self, project: Project) -> dict:
        """Who created the project."""
        owner = project.owner
        return {
            "id": owner.pk,
            "name": sender_name(owner),
            "avatar": owner.avatar.url if owner.avatar else None,
        }

    def _team_bookings(self, project: Project) -> list:
        """
        The hired and invited bookings, from the list's prefetch when there
        is one (D-076), otherwise read now.
        """
        prefetched = getattr(project, "team_bookings", None)
        if prefetched is not None:
            return prefetched
        return list(
            project.bookings.filter(status__in=(*HIRED, *INVITED)).select_related(
                "creator__user"
            )
        )

    def _role(self, project: Project) -> str | None:
        """The viewer's role, worked out once per project (D-076)."""
        roles = self.__dict__.setdefault("_roles", {})
        if project.pk not in roles:
            roles[project.pk] = role_in_project(
                project, self._viewer(), team=self._team_bookings(project)
            )
        return roles[project.pk]

    def get_my_role(self, project: Project) -> str | None:
        """owner, member or invited (see services.role_in_project)."""
        return self._role(project)

    def get_team(self, project: Project) -> list[dict]:
        """
        Everyone hired or asked, newest status first.

        The owner also sees each booking id, to open it. Declined and
        cancelled requests are left out.
        """
        is_owner = project.owner_id == self._viewer().pk
        team = []
        for booking in self._team_bookings(project):
            user = booking.creator.user
            team.append(
                {
                    "creator_id": booking.creator_id,
                    "user_id": user.pk,
                    "name": booking.creator.display_name,
                    "avatar": user.avatar.url if user.avatar else None,
                    "project_role": booking.project_role,
                    "status": booking.status,
                    "hired": booking.status in HIRED,
                    "booking_id": booking.pk if is_owner else None,
                }
            )
        return team

    def get_unread_count(self, project: Project) -> int:
        """Unread group messages; 0 for people outside the chat."""
        if self._role(project) not in ("owner", "member"):
            return 0
        return unread_count(project, self._viewer())

    def get_last_message(self, project: Project) -> dict | None:
        """Newest group message, for list previews; chat members only."""
        if self._role(project) not in ("owner", "member"):
            return None
        message = project.messages.select_related("sender").last()
        return message_payload(message) if message else None

    def validate_title(self, value: str) -> str:
        """A project needs a name."""
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Give the project a name.")
        return value

    def validate_shoot_date(self, value):
        """
        Only future shoot dates for new or moved projects.

        Raises:
            ValidationError: the date is today or earlier.
        """
        if value is not None and value <= timezone.localdate():
            if self.instance is None or self.instance.shoot_date != value:
                raise serializers.ValidationError("Choose a date after today.")
        if value is not None and value > latest_date():  # D-050.
            raise serializers.ValidationError(
                "Choose a date within the next two years."
            )
        return value

    def validate_budget_npr(self, value):
        """
        A budget, if given, is NPR 1 up to the cap (D-050).

        Raises:
            ValidationError: zero or over the cap.
        """
        if value is not None and not 1 <= value <= MAX_NPR:
            raise serializers.ValidationError(
                f"Enter a budget between NPR 1 and NPR {MAX_NPR:,}."
            )
        return value
