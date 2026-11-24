"""
The PhotoSathi user model.

One custom `User` table holds every account. A `role` field says whether the
person hires (Client), gets hired (Creator) or runs the platform (Admin).
Creator profile details (bio, gear, location) live in the `creators` app
in a later sprint, so this table stays small.
"""

from django.contrib.auth.models import AbstractUser
from django.db import models

from creators.choices import BUSINESS_TYPE_CHOICES

from .managers import UserManager


class User(AbstractUser):
    """
    A PhotoSathi account that logs in with email and has one role (D-013).

    Fields beyond Django's defaults:
        email: unique login identifier (replaces `username`).
        role: Client, Creator or Admin.
        email_verified: the person proved they own `email` (D-053).
    """

    class Role(models.TextChoices):
        """The three account types from README §3."""

        CLIENT = "client", "Client"
        CREATOR = "creator", "Creator"
        ADMIN = "admin", "Admin"

    # Email is the login, so Django's username column is removed.
    username = None
    email = models.EmailField("email address", unique=True)
    role = models.CharField(
        max_length=10,
        choices=Role.choices,
        default=Role.CLIENT,
        db_index=True,  # Search lists creators, so filtering by role is common.
    )

    # D-053: only password sign-ups start unverified (RegisterSerializer sets
    # False until the emailed link is opened). Google has already checked
    # its addresses, and admins, seeded demo accounts and test users are
    # made by trusted code, so everyone else starts verified.
    email_verified = models.BooleanField(default=True)

    # Profile picture, or a studio's logo (D-041). Always a 400 px square
    # WebP made by creators.media.compress_avatar, never the raw upload.
    avatar = models.ImageField(upload_to="avatars/", blank=True)
    # D-070: a client hiring for a business (restaurant, hotel...); shown
    # to creators on bookings instead of the person's name.
    business_name = models.CharField(max_length=120, blank=True)
    business_type = models.CharField(
        max_length=20, choices=BUSINESS_TYPE_CHOICES, blank=True
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []  # createsuperuser asks only for email.

    objects = UserManager()

    class Meta:
        ordering = ["-date_joined"]

    def __str__(self) -> str:
        """Show the email in the admin and in logs."""
        return self.email

    @property
    def is_client(self) -> bool:
        """True if this account hires creators."""
        return self.role == self.Role.CLIENT

    @property
    def is_creator(self) -> bool:
        """True if this account offers photo/video services."""
        return self.role == self.Role.CREATOR

    @property
    def is_studio(self) -> bool:
        """
        True if this is a Creator account registered as a photo studio.

        Studios are creators with `kind="studio"` on their profile (D-025),
        so they keep every creator feature and can also hire freelancers.
        """
        profile = getattr(self, "creator_profile", None) if self.is_creator else None
        return profile is not None and profile.kind == "studio"

    @property
    def can_hire(self) -> bool:
        """True if this account may request bookings: clients and studios (D-025)."""
        return self.is_client or self.is_studio

    @property
    def display_name(self) -> str:
        """
        How this person is named everywhere others see them: bookings,
        chat, project chat, notifications, insights and the CRM.

        A creator or studio by their profile name (a studio's is its
        business name, D-025); a client hiring for a business by that
        business (D-070); anyone else by full name, or the first part of
        their email when no name is set.

        One rule in one place: there used to be five copies of it, and
        they had drifted (some ignored business names).
        """
        profile = getattr(self, "creator_profile", None) if self.is_creator else None
        if profile is not None:
            return profile.display_name
        if self.business_name:
            return self.business_name
        return self.get_full_name() or self.email.split("@")[0]

    @property
    def is_platform_admin(self) -> bool:
        """
        True if this account moderates the platform.

        Named `is_platform_admin`, not `is_admin`, so it is never confused
        with Django's `is_staff` / `is_superuser` flags.
        """
        return self.role == self.Role.ADMIN
