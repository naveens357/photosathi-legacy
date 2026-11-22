"""
Database models for shoot categories and creator profiles.

A `CreatorProfile` holds the public, searchable details of a Creator
account. It is a separate table from `User` so login data and marketplace
data stay apart (D-013).
"""

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.contrib.postgres.indexes import GinIndex
from django.db import models

from .choices import DISTRICT_CHOICES, LANGUAGE_CHOICES, NICHE_CHOICES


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
        kind: an individual freelancer or a photo studio (D-025).
        business_name: a studio's trading name, shown instead of the
            owner's personal name.
        website: optional link to the creator's own site or social page.
    """

    class Kind(models.TextChoices):
        """Who is behind the profile (D-025)."""

        INDIVIDUAL = "individual", "Individual creator"
        STUDIO = "studio", "Photo studio"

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
    # D-043: content creators / influencers shoot and post for businesses;
    # editors cut photos and videos others shot.
    offers_content = models.BooleanField(default=False)
    offers_editing = models.BooleanField(default=False)
    # D-072: aerial photos and video with a drone, a skill clients ask for
    # (weddings, real estate, hotels, treks).
    offers_drone = models.BooleanField(default=False)
    # Public social pages, mainly for influencers (D-043).
    instagram_url = models.URLField(blank=True)
    tiktok_url = models.URLField(blank=True)
    youtube_url = models.URLField(blank=True)
    # Self-reported total followers; shown with that label because
    # PhotoSathi can't check it.
    followers = models.PositiveIntegerField(null=True, blank=True)
    # D-073: average views per reel or video, also self-reported:
    # Instagram and TikTok only share real numbers with apps the
    # influencer connects, and reading them off their pages breaks those
    # sites' terms.
    avg_views = models.PositiveIntegerField(null=True, blank=True)
    # D-073: an admin looked at the accounts (or screenshots of their
    # insights) and the numbers match. Cleared when the numbers change.
    followers_checked = models.BooleanField(default=False)
    # D-073: an influencer confirms their account is public, so businesses
    # (and the admin checking the numbers) can see it.
    account_public = models.BooleanField(default=False)
    # D-070: what an influencer makes content about (see NICHE_CHOICES).
    content_niches = ArrayField(
        models.CharField(max_length=20, choices=NICHE_CHOICES),
        default=list,
        blank=True,
    )
    # D-070: where a studio's office is: a Google Maps link or an address,
    # shown as a map on the profile so clients can visit.
    map_location = models.CharField(max_length=300, blank=True)
    gear = models.TextField(max_length=1000, blank=True)
    # A Postgres array keeps the list in one column; fine because languages
    # are only filtered, never joined on (D-003, D-015).
    languages = ArrayField(
        models.CharField(max_length=20, choices=LANGUAGE_CHOICES),
        default=list,
        blank=True,
    )
    is_verified = models.BooleanField(default=False)
    kind = models.CharField(
        max_length=10, choices=Kind.choices, default=Kind.INDIVIDUAL, db_index=True
    )
    business_name = models.CharField(max_length=120, blank=True)
    website = models.URLField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        # D-076: the niche filter searches inside content_niches.
        indexes = [GinIndex(fields=["content_niches"], name="creator_niches_gin")]

    def __str__(self) -> str:
        """Show the owner's email in the admin."""
        return f"Profile of {self.user.email}"

    @property
    def display_name(self) -> str:
        """
        The name clients see: a studio's business name, otherwise the
        person's full name, otherwise the first part of their email.
        """
        if self.kind == self.Kind.STUDIO and self.business_name:
            return self.business_name
        return self.user.get_full_name() or self.user.email.split("@")[0]


class StudioMember(models.Model):
    """
    A photographer, cinematographer or other crew member listed on a
    studio's profile (D-025).

    Two kinds of member:
    - On PhotoSathi: `creator` points to their own profile. They start as
      "invited" and appear publicly only after they accept, so a studio
      can't claim someone who doesn't work with it.
    - Not on PhotoSathi: `name`, `role` and an optional `link` (Instagram,
      website). Shown with a "not on PhotoSathi" note because nobody has
      confirmed them.
    """

    class Role(models.TextChoices):
        """What the member does for the studio."""

        PHOTOGRAPHER = "photographer", "Photographer"
        CINEMATOGRAPHER = "cinematographer", "Cinematographer"
        EDITOR = "editor", "Editor"
        ASSISTANT = "assistant", "Assistant"
        # D-078: roles studios assign in the business manager.
        DRONE = "drone", "Drone pilot"
        DESIGNER = "designer", "Album designer"
        MANAGER = "manager", "Manager"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        """Whether the member is confirmed."""

        INVITED = "invited", "Invited (waiting for reply)"
        ACTIVE = "active", "Active (accepted)"
        DECLINED = "declined", "Declined"
        LISTED = "listed", "Listed (not on PhotoSathi)"

    studio = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="team"
    )
    creator = models.ForeignKey(
        CreatorProfile,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="studio_memberships",
    )
    name = models.CharField(max_length=120, blank=True)
    role = models.CharField(max_length=20, choices=Role.choices)
    link = models.URLField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["role", "created_at"]
        constraints = [
            # A creator can be invited to the same studio only once.
            models.UniqueConstraint(
                fields=["studio", "creator"],
                condition=models.Q(creator__isnull=False),
                name="one_membership_per_creator_per_studio",
            ),
            # Either a PhotoSathi profile or a typed-in name, never neither.
            models.CheckConstraint(
                condition=models.Q(creator__isnull=False) | ~models.Q(name=""),
                name="member_has_profile_or_name",
            ),
        ]

    def __str__(self) -> str:
        """Member and studio, for the admin."""
        who = self.creator.display_name if self.creator_id else self.name
        return f"{who} ({self.role}) at {self.studio.display_name}"


# D-062: what each cancellation policy means, shown wherever a package is.
CANCELLATION_TEXT = {
    "flexible": "Free to cancel up to 7 days before the shoot.",
    "moderate": (
        "Free to cancel up to 30 days before the shoot; after that any "
        "advance paid is kept."
    ),
    "strict": "Any advance paid is kept once the booking is confirmed.",
}


class Package(models.Model):
    """
    A priced service a creator offers, in Nepali rupees (README §3, MVP item 4).

    Fields:
        rate_type: whether `price_npr` is per hour, per day or a fixed package.
        is_active: hidden packages can't be booked but old bookings keep them.
    """

    class RateType(models.TextChoices):
        """How the price is charged."""

        HOUR = "hour", "Per hour"
        DAY = "day", "Per day"
        PACKAGE = "package", "Fixed package"

    class Cancellation(models.TextChoices):
        """
        What happens if the client cancels (D-062). No money moves through
        PhotoSathi (D-026); the policy tells both sides what they agreed.
        """

        FLEXIBLE = "flexible", "Flexible"
        MODERATE = "moderate", "Moderate"
        STRICT = "strict", "Strict"

    creator = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="packages"
    )
    title = models.CharField(max_length=100)
    description = models.TextField(max_length=1000, blank=True)
    category = models.ForeignKey(
        Category, on_delete=models.SET_NULL, null=True, blank=True
    )
    # Whole rupees: NPR prices are never quoted in paisa for this service.
    price_npr = models.PositiveIntegerField()
    rate_type = models.CharField(
        max_length=10, choices=RateType.choices, default=RateType.PACKAGE
    )
    cancellation_policy = models.CharField(
        max_length=10, choices=Cancellation.choices, default=Cancellation.MODERATE
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["price_npr"]

    def __str__(self) -> str:
        """Show title and price in the admin."""
        return f"{self.title} (NPR {self.price_npr:,})"


class Album(models.Model):
    """
    A portfolio album of one shoot type, e.g. "Weddings 2026" (README §3).

    Holds compressed photos and YouTube/Vimeo videos (D-006, D-008).
    """

    creator = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="albums"
    )
    title = models.CharField(max_length=100)
    description = models.TextField(max_length=1000, blank=True)
    category = models.ForeignKey(
        Category, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        """Show the album title in the admin."""
        return self.title


def photo_upload_path(photo: "Photo", filename: str) -> str:
    """
    Build the storage path for a photo: `portfolio/<creator id>/<filename>`.

    Grouping by creator makes it easy to remove all of one creator's files.
    """
    return f"portfolio/{photo.album.creator_id}/{filename}"


class Photo(models.Model):
    """
    One compressed portfolio photo (D-006).

    Only the web-ready copies are stored: a display WebP (long edge max
    2048 px) and a 400 px thumbnail. The original upload is not kept.
    """

    album = models.ForeignKey(Album, on_delete=models.CASCADE, related_name="photos")
    image = models.ImageField(upload_to=photo_upload_path)
    thumbnail = models.ImageField(upload_to=photo_upload_path)
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    caption = models.CharField(max_length=200, blank=True)
    # D-075: where the subject is, in % from the left and top, so cropped
    # previews centre on people (see creators/focus.py).
    focus_x = models.FloatField(default=50)
    focus_y = models.FloatField(default=40)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        """Show the file name in the admin."""
        return self.image.name

    def delete(self, *args, **kwargs):
        """
        Delete the row and its two files.

        Why: Django leaves files on disk when a row is deleted, which would
        slowly fill the server SSD (D-005).
        """
        storage_names = [self.image.name, self.thumbnail.name]
        storage = self.image.storage
        result = super().delete(*args, **kwargs)
        for name in storage_names:
            if name:
                storage.delete(name)
        return result


class Video(models.Model):
    """
    A portfolio video hosted on YouTube or Vimeo (D-008).

    Only the link is stored. `embed_url` is worked out once on save so the
    front ends can drop it straight into an <iframe>.
    """

    album = models.ForeignKey(Album, on_delete=models.CASCADE, related_name="videos")
    url = models.URLField()
    embed_url = models.URLField(editable=False)
    title = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        """Show the original link in the admin."""
        return self.url


class Favourite(models.Model):
    """
    A creator someone saved to their shortlist (D-038).

    Saved on the account, so the shortlist follows the person between the
    website and the phone app.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favourites"
    )
    creator = models.ForeignKey(
        CreatorProfile, on_delete=models.CASCADE, related_name="saved_by"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "creator"], name="save_creator_once"
            )
        ]

    def __str__(self) -> str:
        """Who saved whom, for the admin."""
        return f"{self.user} saved {self.creator}"
