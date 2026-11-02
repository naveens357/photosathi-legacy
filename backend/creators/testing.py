"""
Test helper: finish a creator's profile so it is listed (D-045).

Since D-045 only complete profiles appear in search, on profiles and in
booking, so tests that need a findable or bookable creator call
`make_listed()` after creating one. It fills only what is missing, so a
test's own packages, photos and videos stay as the test made them.
"""

from .media import video_embed_url
from .models import Album, Category, CreatorProfile, Package, Photo, Video

# Neutral words only, so search tests' own bio words still decide matches.
FILLER = "Happy to travel anywhere in Nepal for the right job."
TEST_VIDEO = "https://youtu.be/dQw4w9WgXcQ"


def make_listed(profile: CreatorProfile, package: bool = True, work: bool = True):
    """
    Fill in whatever setup step the profile still lacks.

    Args:
        profile: the creator to complete.
        package: add a package if the creator has none.
        work: add a portfolio video if the creator has no photo or video.
            (A video rather than a photo, so shoot-type covers, which come
            from photos, aren't affected.)

    Returns:
        The same profile, saved.
    """
    user = profile.user
    if profile.kind == CreatorProfile.Kind.STUDIO:
        if not profile.business_name.strip():
            profile.business_name = "Test Studio"
    elif not user.first_name.strip():
        user.first_name = "Test"
        user.save(update_fields=["first_name"])
    if len(profile.bio.strip()) < 50:
        profile.bio = f"{profile.bio.strip()} {FILLER}".strip()
    if not profile.district:
        profile.district = "Kathmandu"
    if profile.offers_content:
        # D-073: a public account with enough followers.
        profile.account_public = True
        profile.followers = max(profile.followers or 0, 5000)
        if not (profile.instagram_url or profile.tiktok_url or profile.youtube_url):
            profile.instagram_url = "https://www.instagram.com/photosathi.test"
    profile.save()
    if not profile.specialisations.exists():
        # TransactionTestCase empties the seeded shoot types, so make one.
        category = Category.objects.order_by("pk").first()
        if category is None:
            category = Category.objects.create(name="Wedding", slug="wedding")
        profile.specialisations.add(category)
    if package and not profile.packages.filter(is_active=True).exists():
        Package.objects.create(creator=profile, title="Test package", price_npr=10000)
    has_work = (
        Photo.objects.filter(album__creator=profile).exists()
        or Video.objects.filter(album__creator=profile).exists()
    )
    if work and not has_work:
        album = Album.objects.create(creator=profile, title="Test work")
        Video.objects.create(
            album=album, url=TEST_VIDEO, embed_url=video_embed_url(TEST_VIDEO)
        )
    return profile
