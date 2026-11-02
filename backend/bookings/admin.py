"""Django admin page for bookings, used by admins to look into disputes."""

from django.contrib import admin

from .models import Booking, BusyDate


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    """Read-mostly list of bookings with status filters."""

    list_display = [
        "id",
        "client",
        "creator",
        "event_date",
        "status",
        "agreed_price_npr",
        "created_at",
    ]
    list_filter = ["status", "event_district"]
    search_fields = ["client__email", "creator__user__email", "event_location"]
    date_hierarchy = "event_date"
    raw_id_fields = ["client", "creator", "package"]
    # D-068: days are edited in event_dates; event_date follows its first
    # day on save, so editing it directly would be silently undone.
    readonly_fields = ["event_date"]


@admin.register(BusyDate)
class BusyDateAdmin(admin.ModelAdmin):
    """Days creators marked unavailable (D-037), for support questions."""

    list_display = ["creator", "date", "note"]
    list_filter = ["date"]
    search_fields = ["creator__business_name", "creator__user__email"]
