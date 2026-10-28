"""Django admin page for bookings, used by admins to look into disputes."""

from django.contrib import admin

from .models import Booking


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
