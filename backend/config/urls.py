"""
Root URL routes for the PhotoSathi API.

Every API route sits under `/api/v1/` so a future breaking change can ship
as `/api/v2/` without breaking older mobile app installs (README §6).
"""

from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/auth/", include("accounts.urls")),
    path("api/v1/", include("creators.urls")),
]
