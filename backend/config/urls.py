"""
Root URL routes for the PhotoSathi API.

Every API route sits under `/api/v1/` so a future breaking change can ship
as `/api/v2/` without breaking older mobile app installs (README §6).
"""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from accounts.admin_site import admin_site_class

from .health import HealthView

# D-059: login limit, plus an authenticator-app code when ADMIN_2FA is on.
# Swapping the class keeps every app's @admin.register on the same site.
admin.site.__class__ = admin_site_class()
admin.site.site_header = "PhotoSathi admin"
admin.site.site_title = "PhotoSathi admin"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", HealthView.as_view(), name="health"),  # D-076
    path("api/v1/auth/", include("accounts.urls")),
    path("api/v1/", include("creators.urls")),
    path("api/v1/", include("bookings.urls")),
    path("api/v1/", include("reviews.urls")),
    path("api/v1/", include("chat.urls")),
    path("api/v1/", include("projects.urls")),
    path("api/v1/", include("moderation.urls")),
    path("api/v1/", include("notifications.urls")),
    path("api/v1/", include("assistant.urls")),  # D-077
    path("api/v1/", include("business.urls")),  # D-078
]

# In development Django serves uploaded photos itself. In production the
# web server (e.g. Nginx) serves /media/ straight from disk instead.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
