"""
Django admin pages for categories and creator profiles.

This is where admins manage categories and verify creators until a
dedicated admin dashboard is built (Sprint 4).
"""

from django.contrib import admin

from .models import Category, CreatorProfile


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    """Add, rename or hide shoot categories."""

    list_display = ["name", "slug", "is_active"]
    list_editable = ["is_active"]
    prepopulated_fields = {"slug": ["name"]}
    search_fields = ["name"]


@admin.register(CreatorProfile)
class CreatorProfileAdmin(admin.ModelAdmin):
    """Review creator profiles and mark them verified."""

    list_display = ["user", "district", "city", "is_verified", "updated_at"]
    list_filter = ["is_verified", "district", "offers_video"]
    search_fields = ["user__email", "user__first_name", "user__last_name", "city"]
    filter_horizontal = ["specialisations"]
    autocomplete_fields = ["user"]
