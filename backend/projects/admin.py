"""Admin pages for projects (D-044), for support and moderation."""

from django.contrib import admin

from .models import Project, ProjectMessage


class ProjectMessageInline(admin.TabularInline):
    """The group chat, read-only, under its project."""

    model = ProjectMessage
    extra = 0
    readonly_fields = ["sender", "body", "created_at"]
    can_delete = False


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    """Projects with their owner and status."""

    list_display = ["title", "owner", "status", "shoot_date", "updated_at"]
    list_filter = ["status"]
    search_fields = ["title", "owner__email"]
    inlines = [ProjectMessageInline]
