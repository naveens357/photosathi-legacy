"""Django admin for notifications: read-only, for checking what someone was told."""

from django.contrib import admin

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    """Notifications, newest first, searchable by recipient."""

    list_display = ["user", "text", "is_read", "updated_at"]
    list_filter = ["is_read", "target_type"]
    search_fields = ["user__email", "text"]
    readonly_fields = [f.name for f in Notification._meta.fields]
