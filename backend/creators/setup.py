"""
Profile setup (D-045): what a professional must fill in before they are
listed anywhere on PhotoSathi.

A new photographer, studio, content creator or editor isn't shown in
search, on the home page, in compare or saved lists, and can't be booked
until their profile is complete. Both checks live here so they always
agree:
- `setup_missing(profile)` lists what one profile still lacks (for the
  setup checklist on the website and in the app);
- `listed()` is the same rule as a database filter, so search and
  every other public list hide incomplete profiles in one query.

A confirmed email address is one of the steps (D-053), so nobody can list
a business under someone else's email.
"""

from django.db.models import Exists, OuterRef, Q
from django.db.models.functions import Length, Trim

from .models import CreatorProfile, Package, Photo, Video

MIN_BIO_LENGTH = 50
# D-073: an influencer's biggest single account must reach this many
# followers before they are listed.
MIN_INFLUENCER_FOLLOWERS = 5000

# Order matters: the checklist shows them in this order.
STEPS = [
    ("email", "Confirm your email address"),  # D-053
    ("name", "Your name, or your studio's name"),
    ("bio", f"A short bio (at least {MIN_BIO_LENGTH} characters)"),
    ("district", "The district you work from"),
    # D-070: influencers may pick content niches instead of shoot types.
    ("shoot_types", "At least one shoot type or content niche"),
    ("package", "At least one package with a price"),
    ("portfolio", "At least one portfolio photo or video"),
    # D-073: only for creators who make content (influencers).
    (
        "audience",
        f"A public Instagram, TikTok or YouTube account with at least "
        f"{MIN_INFLUENCER_FOLLOWERS:,} followers",
    ),
]
STEP_LABELS = dict(STEPS)


def setup_missing(profile: CreatorProfile) -> list[str]:
    """
    The setup steps this profile hasn't done yet, as keys of STEPS.

    An empty list means the profile is complete and listed.
    """
    missing = []
    if not profile.user.email_verified:
        missing.append("email")
    is_studio = profile.kind == CreatorProfile.Kind.STUDIO
    if not (
        profile.business_name.strip() if is_studio else profile.user.first_name.strip()
    ):
        missing.append("name")
    if len(profile.bio.strip()) < MIN_BIO_LENGTH:
        missing.append("bio")
    if not profile.district:
        missing.append("district")
    if not profile.specialisations.exists() and not profile.content_niches:
        missing.append("shoot_types")
    if not profile.packages.filter(is_active=True).exists():
        missing.append("package")
    has_work = (
        Photo.objects.filter(album__creator=profile).exists()
        or Video.objects.filter(album__creator=profile).exists()
    )
    if not has_work:
        missing.append("portfolio")
    if profile.offers_content and not (
        profile.account_public
        and (profile.followers or 0) >= MIN_INFLUENCER_FOLLOWERS
        and (profile.instagram_url or profile.tiktok_url or profile.youtube_url)
    ):
        missing.append("audience")
    return missing


def listed(queryset):
    """
    Keep only complete profiles (the database version of setup_missing).

    Each check is an EXISTS subquery, so profiles with many packages or
    photos are never duplicated.
    """
    through = CreatorProfile.specialisations.through
    return (
        queryset.annotate(_bio_length=Length(Trim("bio")))
        .filter(
            Q(kind=CreatorProfile.Kind.STUDIO, business_name__regex=r"\S")
            | Q(kind=CreatorProfile.Kind.INDIVIDUAL, user__first_name__regex=r"\S"),
            _bio_length__gte=MIN_BIO_LENGTH,
        )
        .exclude(district="")
        .filter(user__email_verified=True)
        .filter(
            Exists(Package.objects.filter(creator=OuterRef("pk"), is_active=True)),
        )
        # A shoot type, or for influencers a content niche (D-070).
        .filter(
            Exists(through.objects.filter(creatorprofile_id=OuterRef("pk")))
            | ~Q(content_niches=[])
        )
        .filter(
            Exists(Photo.objects.filter(album__creator=OuterRef("pk")))
            | Exists(Video.objects.filter(album__creator=OuterRef("pk")))
        )
        # D-073: influencers need a public account with enough followers.
        .filter(
            Q(offers_content=False)
            | (
                Q(account_public=True, followers__gte=MIN_INFLUENCER_FOLLOWERS)
                & (~Q(instagram_url="") | ~Q(tiktok_url="") | ~Q(youtube_url=""))
            )
        )
    )
