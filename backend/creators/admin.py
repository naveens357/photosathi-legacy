"""
Django admin pages for categories and creator profiles.

This is where admins manage categories and verify creators until a
dedicated admin dashboard is built (Sprint 4).
"""

from django.contrib import admin

from .models import (
    Album,
    Category,
    CreatorProfile,
    Favourite,
    Package,
    Photo,
    StudioMember,
    Video,
)


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    """Add, rename or hide shoot categories."""

    list_display = ["name", "slug", "is_active"]
    list_editable = ["is_active"]
    prepopulated_fields = {"slug": ["name"]}
    search_fields = ["name"]


@admin.register(CreatorProfile)
class CreatorProfileAdmin(admin.ModelAdmin):
    """Review creator profiles, verify them, or hide a creator from the site."""

    list_display = [
        "user",
        "business_name",
        "kind",
        "district",
        "is_verified",
        "followers",
        "followers_checked",
    ]
    list_filter = [
        "kind",
        "is_verified",
        "district",
        "offers_video",
        "offers_content",
        "followers_checked",
    ]
    search_fields = ["user__email", "user__first_name", "user__last_name", "city"]
    filter_horizontal = ["specialisations"]
    autocomplete_fields = ["user"]
    actions = [
        "verify",
        "remove_verification",
        "check_followers",
        "uncheck_followers",
        "deactivate_account",
    ]

    @admin.action(description="Mark selected creators as verified")
    def verify(self, request, queryset) -> None:
        """Give the verified badge after an admin has checked the creator."""
        updated = queryset.update(is_verified=True)
        self.message_user(request, f"{updated} creator(s) verified.")

    @admin.action(description="Remove verified badge")
    def remove_verification(self, request, queryset) -> None:
        """Take the badge away, e.g. after a valid report."""
        updated = queryset.update(is_verified=False)
        self.message_user(request, f"{updated} creator(s) un-verified.")

    @admin.action(description="Mark follower and view numbers as checked")
    def check_followers(self, request, queryset) -> None:
        """
        D-073: after opening the creator's accounts (or their insights
        screenshots) and seeing the numbers match.
        """
        updated = queryset.update(followers_checked=True)
        self.message_user(request, f"{updated} profile(s) marked as checked.")

    @admin.action(description="Remove the followers-checked mark")
    def uncheck_followers(self, request, queryset) -> None:
        """Undo the check, e.g. when the numbers look wrong."""
        updated = queryset.update(followers_checked=False)
        self.message_user(request, f"{updated} profile(s) unmarked.")

    @admin.action(description="Deactivate account (hide from site, block login)")
    def deactivate_account(self, request, queryset) -> None:
        """
        Ban a creator without deleting their booking history.

        Inactive users can't log in and are left out of public views.
        """
        users = [profile.user for profile in queryset.select_related("user")]
        for user in users:
            user.is_active = False
            user.save(update_fields=["is_active"])
        self.message_user(request, f"{len(users)} account(s) deactivated.")


class PhotoInline(admin.TabularInline):
    """Photos shown inside their album's admin page."""

    model = Photo
    extra = 0
    fields = ["thumbnail", "caption", "width", "height"]
    readonly_fields = ["thumbnail", "width", "height"]


class VideoInline(admin.TabularInline):
    """Videos shown inside their album's admin page."""

    model = Video
    extra = 0
    fields = ["url", "title"]


@admin.register(Album)
class AlbumAdmin(admin.ModelAdmin):
    """Look at a creator's albums, e.g. when a report mentions them."""

    list_display = ["title", "creator", "category", "created_at"]
    search_fields = ["title", "creator__user__email"]
    inlines = [PhotoInline, VideoInline]


@admin.register(Package)
class PackageAdmin(admin.ModelAdmin):
    """See every package and its NPR price."""

    list_display = ["title", "creator", "price_npr", "rate_type", "is_active"]
    list_filter = ["rate_type", "is_active"]
    search_fields = ["title", "creator__user__email"]


@admin.register(StudioMember)
class StudioMemberAdmin(admin.ModelAdmin):
    """Studio teams, e.g. to check a report about a fake team listing."""

    list_display = ["studio", "creator", "name", "role", "status", "created_at"]
    list_filter = ["status", "role"]
    search_fields = ["studio__business_name", "name", "creator__user__email"]
    raw_id_fields = ["studio", "creator"]


@admin.register(Favourite)
class FavouriteAdmin(admin.ModelAdmin):
    """Saved creators (D-038); read-only, as they belong to each person."""

    list_display = ["user", "creator", "created_at"]
    search_fields = ["user__email", "creator__business_name"]

    def has_add_permission(self, request) -> bool:
        """People save creators themselves; admins only look."""
        return False
