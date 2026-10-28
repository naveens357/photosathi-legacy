"""
Database models for shoot categories and creator profiles.

A `CreatorProfile` holds the public, searchable details of a Creator
account. It is a separate table from `User` so login data and marketplace
data stay apart (D-013).
"""

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models

from .choices import DISTRICT_CHOICES, LANGUAGE_CHOICES


class Category(models.Model):
    """
    A type of shoot, such as Wedding or Product (README §3).

    Admins add, rename and hide categories in the Django admin, so new shoot
    types never need a code change ("Admin: category management").
    """

    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(max_length=60, unique=True)
    # Hiding instead of deleting keeps old profiles and bookings intact.
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self) -> str:
        """Show the category name in the admin."""
        return self.name


class CreatorProfile(models.Model):
    """
    The public profile of one Creator (README §3, MVP item 2).

    Fields:
        user: the Creator account this profile belongs to (one each).
        bio: free-text introduction.
        district / city: where the creator is based (D-015).
        specialisations: shoot categories the creator covers.
        offers_photo / offers_video: lets clients filter photo vs video.
        gear: cameras, lenses, drones etc., as free text.
        languages: languages the creator can work in (D-015).
        is_verified: set only by an admin after checking the creator.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="creator_profile",
        # SECURITY: only Creator accounts can own a profile.
        limit_choices_to={"role": "creator"},
    )
    bio = models.TextField(max_length=1000, blank=True)
    district = models.CharField(
        max_length=30, choices=DISTRICT_CHOICES, blank=True, db_index=True
    )
    city = models.CharField(max_length=100, blank=True)
    specialisations = models.ManyToManyField(
        Category, blank=True, related_name="creators"
    )
    offers_photo = models.BooleanField(default=True)
    offers_video = models.BooleanField(default=False)
    gear = models.TextField(max_length=1000, blank=True)
    # A Postgres array keeps the list in one column; fine because languages
    # are only filtered, never joined on (D-003, D-015).
    languages = ArrayField(
        models.CharField(max_length=20, choices=LANGUAGE_CHOICES),
        default=list,
        blank=True,
    )
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        """Show the owner's email in the admin."""
        return f"Profile of {self.user.email}"
