"""
Admin queue for reports (D-020).

Admins open a report, look at the creator or review, act on it (e.g.
remove the verified badge, deactivate the account, delete the review),
then mark the report resolved or dismissed.
"""

from django.contrib import admin
from django.db.models import Case, IntegerField, Value, When
from django.utils import timezone

from .models import Report


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    """Open reports first; bulk actions to close them."""

    list_display = [
        "id",
        "reason",
        "creator",
        "review",
        "reporter",
        "status",
        "created_at",
    ]
    list_filter = ["status", "reason"]
    search_fields = ["details", "reporter__email", "creator__user__email"]
    raw_id_fields = ["reporter", "creator", "review"]
    readonly_fields = ["created_at", "resolved_at"]
    actions = ["mark_resolved", "mark_dismissed"]

    def get_queryset(self, request):
        """Show open reports at the top of the queue, newest first."""
        open_first = Case(
            When(status=Report.Status.OPEN, then=Value(0)),
            default=Value(1),
            output_field=IntegerField(),
        )
        return (
            super()
            .get_queryset(request)
            .annotate(open_first=open_first)
            .order_by("open_first", "-created_at")
        )

    @admin.action(description="Mark as resolved (action taken)")
    def mark_resolved(self, request, queryset) -> None:
        """Close the selected reports as resolved."""
        queryset.update(status=Report.Status.RESOLVED, resolved_at=timezone.now())

    @admin.action(description="Mark as dismissed (no action)")
    def mark_dismissed(self, request, queryset) -> None:
        """Close the selected reports as dismissed."""
        queryset.update(status=Report.Status.DISMISSED, resolved_at=timezone.now())
