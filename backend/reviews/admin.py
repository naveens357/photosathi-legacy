"""Django admin page for reviews, so admins can act on reported reviews."""

from django.contrib import admin

from .models import Review


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    """List and search reviews; delete abusive ones after a report."""

    list_display = ["id", "creator", "client", "rating", "created_at"]
    list_filter = ["rating"]
    search_fields = ["comment", "creator__user__email", "client__email"]
    raw_id_fields = ["booking", "creator", "client"]
