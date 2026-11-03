"""
Serializers for categories, creator profiles, packages and portfolios.
"""

from urllib.parse import urlparse

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Avg
from rest_framework import serializers

from config.limits import MAX_NPR

from .choices import LANGUAGE_CHOICES, NICHE_CHOICES
from .media import (
    check_map_location,
    compress_portfolio_image,
    map_urls,
    video_embed_url,
)
from .models import (
    CANCELLATION_TEXT,
    Album,
    Category,
    CreatorProfile,
    Package,
    Photo,
    StudioMember,
    Video,
)


class MediaUrlField(serializers.ImageField):
    """
    Output a stored file as a site-relative URL, e.g. `/media/portfolio/...`.

    Why: the web app fetches some pages server-side inside Docker, where the
    API's host name differs from the one the browser sees. A relative URL
    works in both places once the front end adds its API base URL.
    """

    def to_representation(self, value) -> str | None:
        """Return the file's URL, or None when no file is set."""
        return value.url if value else None


class CategorySerializer(serializers.ModelSerializer):
    """A shoot category, as shown in dropdowns and filters."""

    class Meta:
        model = Category
        fields = ["id", "name", "slug"]


def active_category_field(**kwargs) -> serializers.SlugRelatedField:
    """
    Build a field that accepts a category slug, e.g. `"wedding"`.

    Hidden categories can't be newly chosen. Slugs are used so the web and
    mobile apps never need database ids.
    """
    return serializers.SlugRelatedField(
        slug_field="slug", queryset=Category.objects.filter(is_active=True), **kwargs
    )


class PackageSerializer(serializers.ModelSerializer):
    """A priced service in NPR, read publicly and edited by its creator."""

    category = active_category_field(required=False, allow_null=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    cancellation_text = serializers.SerializerMethodField()

    class Meta:
        model = Package
        fields = [
            "id",
            "title",
            "description",
            "category",
            "category_name",
            "price_npr",
            "rate_type",
            "cancellation_policy",
            "cancellation_text",
            "is_active",
        ]

    def get_cancellation_text(self, package: Package) -> str:
        """What the package's cancellation policy means, in plain words (D-062)."""
        return CANCELLATION_TEXT[package.cancellation_policy]

    def validate_price_npr(self, value: int) -> int:
        """
        Reject prices of zero.

        Raises:
            ValidationError: the price is below NPR 1.
        """
        if value < 1:
            raise serializers.ValidationError("Price must be at least NPR 1.")
        if value > MAX_NPR:  # D-050.
            raise serializers.ValidationError(f"Prices can't be over NPR {MAX_NPR:,}.")
        return value


class PhotoSerializer(serializers.ModelSerializer):
    """A compressed portfolio photo, as shown in galleries."""

    image = MediaUrlField(read_only=True)
    thumbnail = MediaUrlField(read_only=True)

    class Meta:
        model = Photo
        fields = [
            "id",
            "album",
            "image",
            "thumbnail",
            "width",
            "height",
            "caption",
            "focus_x",
            "focus_y",
        ]
        read_only_fields = ["width", "height", "focus_x", "focus_y"]


class OwnAlbumMixin:
    """
    Limit the `album` field to the signed-in creator's own albums.

    SECURITY: without this, a creator could add photos to another
    creator's album by guessing its id.
    """

    def get_fields(self):
        """Narrow the album choices to albums owned by the request user."""
        fields = super().get_fields()
        request = self.context.get("request")
        if "album" in fields and not fields["album"].read_only:
            user = getattr(request, "user", None)
            # Anonymous viewers (e.g. a public profile that nests videos)
            # get no album choices at all; they can't write anyway.
            fields["album"].queryset = (
                Album.objects.filter(creator__user=user)
                if user is not None and user.is_authenticated
                else Album.objects.none()
            )
        return fields


class PhotoUploadSerializer(OwnAlbumMixin, serializers.ModelSerializer):
    """
    Accepts one uploaded photo and stores only compressed copies (D-006).
    """

    file = serializers.FileField(write_only=True)
    image = MediaUrlField(read_only=True)
    thumbnail = MediaUrlField(read_only=True)

    class Meta:
        model = Photo
        fields = [
            "id",
            "album",
            "file",
            "caption",
            "image",
            "thumbnail",
            "width",
            "height",
        ]
        read_only_fields = ["width", "height"]

    def validate_file(self, upload):
        """
        Compress the upload, turning file problems into a 400 response.

        Returns:
            The compressed files and size from `compress_portfolio_image`.
        """
        try:
            return compress_portfolio_image(upload)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error

    def create(self, validated_data: dict) -> Photo:
        """Save the compressed copies; the original upload is discarded."""
        processed = validated_data.pop("file")
        return Photo.objects.create(**validated_data, **processed)


class VideoSerializer(OwnAlbumMixin, serializers.ModelSerializer):
    """A YouTube/Vimeo video link in an album (D-008)."""

    class Meta:
        model = Video
        fields = ["id", "album", "url", "embed_url", "title"]
        read_only_fields = ["embed_url"]

    def validate(self, attrs: dict) -> dict:
        """
        Work out the embeddable link, rejecting non-YouTube/Vimeo links.

        Raises:
            ValidationError: the link isn't a recognised video link.
        """
        try:
            attrs["embed_url"] = video_embed_url(attrs["url"])
        except DjangoValidationError as error:
            raise serializers.ValidationError({"url": error.messages}) from error
        return attrs


class AlbumSerializer(serializers.ModelSerializer):
    """A portfolio album with its photos and videos."""

    category = active_category_field(required=False, allow_null=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    photos = PhotoSerializer(many=True, read_only=True)
    videos = VideoSerializer(many=True, read_only=True)

    class Meta:
        model = Album
        fields = [
            "id",
            "title",
            "description",
            "category",
            "category_name",
            "photos",
            "videos",
            "created_at",
        ]
        read_only_fields = ["created_at"]


# Profile fields that hold a web address.
URL_FIELDS = ("website", "instagram_url", "tiktok_url", "youtube_url")


def with_scheme(value):
    """
    "naveensubedi.com.np" -> "https://naveensubedi.com.np".

    People type addresses the way they see them in their browser; the
    database stores full links. Empty values and links that already start
    with http:// or https:// are left alone.
    """
    if not isinstance(value, str):
        return value
    value = value.strip()
    if value and not value.lower().startswith(("http://", "https://")):
        value = "https://" + value.lstrip("/")
    return value


class CreatorProfileSerializer(serializers.ModelSerializer):
    """
    A creator profile for search results and for the owner to edit.

    `starting_price_npr`, `average_rating`, `review_count` and
    `cover_thumbnail` are read-only figures added by the list query
    (see `views.public_profiles`). They are None when not added.
    """

    display_name = serializers.SerializerMethodField()
    specialisations = active_category_field(many=True, required=False)
    specialisation_details = CategorySerializer(
        source="specialisations", many=True, read_only=True
    )
    languages = serializers.ListField(
        child=serializers.ChoiceField(choices=LANGUAGE_CHOICES),
        required=False,
        max_length=len(LANGUAGE_CHOICES),
    )
    starting_price_npr = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    cover_thumbnail = serializers.SerializerMethodField()
    cover_focus = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()
    content_niches = serializers.ListField(
        child=serializers.ChoiceField(choices=NICHE_CHOICES),
        required=False,
        max_length=len(NICHE_CHOICES),
    )
    map_embed_url = serializers.SerializerMethodField()
    map_link = serializers.SerializerMethodField()

    def get_map_embed_url(self, profile: CreatorProfile) -> str | None:
        """A Google Maps embed for the studio's location (D-070), or None."""
        return map_urls(profile.map_location)[0]

    def get_map_link(self, profile: CreatorProfile) -> str | None:
        """An "open in Google Maps" link (D-070), or None."""
        return map_urls(profile.map_location)[1]

    def validate_map_location(self, value: str) -> str:
        """Only Google Maps links or plain addresses (D-070)."""
        try:
            return check_map_location(value)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages[0]) from error

    def update(self, instance: CreatorProfile, validated_data: dict) -> CreatorProfile:
        """
        Save changes; new follower or view numbers, other account links, or
        an account no longer public lose the admin's check (D-073), since
        what was checked is no longer what is shown.
        """
        watched = (
            "followers",
            "avg_views",
            "instagram_url",
            "tiktok_url",
            "youtube_url",
            "account_public",
        )
        for field in watched:
            if field in validated_data and validated_data[field] != getattr(
                instance, field
            ):
                instance.followers_checked = False
        return super().update(instance, validated_data)

    def validate_content_niches(self, value: list) -> list:
        """No repeats, kept in the order chosen."""
        return list(dict.fromkeys(value))

    class Meta:
        model = CreatorProfile
        fields = [
            "id",
            "display_name",
            "bio",
            "district",
            "city",
            "specialisations",
            "specialisation_details",
            "offers_photo",
            "offers_video",
            "offers_content",
            "offers_editing",
            "offers_drone",
            "instagram_url",
            "tiktok_url",
            "youtube_url",
            "followers",
            "avg_views",
            "followers_checked",
            "account_public",
            "content_niches",
            "map_location",
            "map_embed_url",
            "map_link",
            "gear",
            "languages",
            "is_verified",
            "kind",
            "business_name",
            "website",
            "starting_price_npr",
            "average_rating",
            "review_count",
            "cover_thumbnail",
            "cover_focus",
            "avatar",
            "updated_at",
        ]
        # SECURITY: only an admin can verify a creator or mark their follower
        # numbers as checked (README §3, Admin; D-073).
        read_only_fields = ["id", "is_verified", "followers_checked", "updated_at"]

    def get_avatar(self, profile: CreatorProfile) -> str | None:
        """The owner's profile picture or studio logo (D-041), if set."""
        avatar = profile.user.avatar
        return avatar.url if avatar else None

    def get_display_name(self, profile: CreatorProfile) -> str:
        """Studio business name, else full name, else email prefix (D-025)."""
        return profile.display_name

    def get_starting_price_npr(self, profile: CreatorProfile) -> int | None:
        """Cheapest active package price, if the query added it."""
        return getattr(profile, "starting_price_npr", None)

    def get_average_rating(self, profile: CreatorProfile) -> float | None:
        """Mean star rating rounded to 1 decimal, if any reviews exist."""
        rating = getattr(profile, "average_rating", None)
        return round(float(rating), 1) if rating is not None else None

    def get_review_count(self, profile: CreatorProfile) -> int:
        """Number of reviews, if the query added it."""
        return getattr(profile, "review_count", None) or 0

    def get_cover_thumbnail(self, profile: CreatorProfile) -> str | None:
        """
        URL of the search card image: the newest portfolio thumbnail, or
        with `work_in` (D-075) the newest one from those shoot types.
        """
        name = getattr(profile, "work_cover", None) or getattr(
            profile, "cover_thumbnail", None
        )
        if not name:
            return None
        return Photo._meta.get_field("thumbnail").storage.url(name)

    def get_cover_focus(self, profile: CreatorProfile) -> list[float]:
        """Where the card image's subject is, [x%, y%] (D-075)."""
        if getattr(profile, "work_cover", None):
            return [profile.work_focus_x, profile.work_focus_y]
        x = getattr(profile, "cover_focus_x", None)
        y = getattr(profile, "cover_focus_y", None)
        return [x if x is not None else 50, y if y is not None else 40]

    def to_internal_value(self, data):
        """
        Add https:// to web addresses typed without it, e.g.
        "naveensubedi.com.np", before the URL check runs.
        """
        if hasattr(data, "copy"):
            data = data.copy()
            for field in URL_FIELDS:
                if field in data:
                    data[field] = with_scheme(data[field])
        return super().to_internal_value(data)

    def validate_languages(self, value: list[str]) -> list[str]:
        """Drop duplicates while keeping the order the creator chose."""
        return list(dict.fromkeys(value))

    def validate(self, attrs: dict) -> dict:
        """
        Make sure the creator offers at least one service (D-043).

        Why: a profile offering nothing would show up in no search filter
        and can't be booked for anything.

        Raises:
            ValidationError: photo, video, content creation and editing are
                all switched off.
        """
        instance = self.instance
        defaults = {
            "offers_photo": True,
            "offers_video": False,
            "offers_content": False,
            "offers_editing": False,
            "offers_drone": False,
        }
        offered = [
            attrs.get(field, getattr(instance, field, default))
            for field, default in defaults.items()
        ]
        if not any(offered):
            raise serializers.ValidationError(
                "Offer at least one service: photo, video, content creation, "
                "editing or drone."
            )
        return attrs

    def _social(self, value: str, hosts: tuple[str, ...], site: str) -> str:
        """
        Accept only a link to the named social site.

        Raises:
            ValidationError: the link points somewhere else.
        """
        if not value:
            return value
        host = (urlparse(value).hostname or "").lower()
        if not any(host == h or host.endswith("." + h) for h in hosts):
            raise serializers.ValidationError(f"Enter a link to your {site} page.")
        return value

    def validate_instagram_url(self, value: str) -> str:
        """An instagram.com link."""
        return self._social(value, ("instagram.com",), "Instagram")

    def validate_tiktok_url(self, value: str) -> str:
        """A tiktok.com link."""
        return self._social(value, ("tiktok.com",), "TikTok")

    def validate_youtube_url(self, value: str) -> str:
        """A youtube.com or youtu.be link."""
        return self._social(value, ("youtube.com", "youtu.be"), "YouTube")


class StudioMemberSerializer(serializers.ModelSerializer):
    """
    A team member as the studio manages it (D-025).

    Send `creator` (a PhotoSathi profile id) to invite someone on the
    platform, or `name` (+ optional `link`) for someone who isn't.
    """

    creator = serializers.PrimaryKeyRelatedField(
        # SECURITY: only active individual creators can be invited.
        queryset=CreatorProfile.objects.filter(
            kind=CreatorProfile.Kind.INDIVIDUAL,
            user__is_active=True,
            user__role="creator",
        ),
        required=False,
        allow_null=True,
    )
    display_name = serializers.SerializerMethodField()

    class Meta:
        model = StudioMember
        fields = ["id", "creator", "display_name", "name", "role", "link", "status"]
        # SECURITY: status is decided by the invited creator, not the studio.
        read_only_fields = ["status"]

    def to_internal_value(self, data):
        """Add https:// to a team member's link typed without it (D-045)."""
        if hasattr(data, "copy") and "link" in data:
            data = data.copy()
            data["link"] = with_scheme(data["link"])
        return super().to_internal_value(data)

    def get_display_name(self, member: StudioMember) -> str:
        """The member's profile name, or the typed-in name."""
        return member.creator.display_name if member.creator_id else member.name

    def validate(self, attrs: dict) -> dict:
        """
        Require exactly one way of identifying the member.

        Raises:
            ValidationError: both or neither of `creator` and `name` given,
                or the creator is already on this studio's team.
        """
        creator, name = attrs.get("creator"), attrs.get("name", "").strip()
        if bool(creator) == bool(name):
            raise serializers.ValidationError(
                "Choose a PhotoSathi creator or type a name, not both."
            )
        studio = self.context["studio"]
        if (
            creator
            and StudioMember.objects.filter(studio=studio, creator=creator).exists()
        ):
            raise serializers.ValidationError(
                {"creator": "This creator is already on your team or invited."}
            )
        attrs["name"] = name
        attrs["status"] = (
            StudioMember.Status.INVITED if creator else StudioMember.Status.LISTED
        )
        return attrs


class PublicTeamMemberSerializer(serializers.ModelSerializer):
    """A team member as clients see them on the studio's profile."""

    display_name = serializers.SerializerMethodField()
    on_photosathi = serializers.SerializerMethodField()

    class Meta:
        model = StudioMember
        fields = ["id", "creator", "display_name", "role", "link", "on_photosathi"]

    def get_display_name(self, member: StudioMember) -> str:
        """The member's profile name, or the typed-in name."""
        return member.creator.display_name if member.creator_id else member.name

    def get_on_photosathi(self, member: StudioMember) -> bool:
        """True if the member has their own (confirmed) PhotoSathi profile."""
        return member.creator_id is not None


class InvitationSerializer(serializers.ModelSerializer):
    """A studio's invitation as the invited creator sees it."""

    studio_id = serializers.IntegerField(source="studio.id", read_only=True)
    studio_name = serializers.CharField(source="studio.display_name", read_only=True)

    class Meta:
        model = StudioMember
        fields = ["id", "studio_id", "studio_name", "role", "status", "created_at"]
        read_only_fields = fields


class CreatorProfileDetailSerializer(CreatorProfileSerializer):
    """
    The full public profile page: profile plus packages and albums, and
    for studios their team; for individuals the studios they work with.
    """

    packages = serializers.SerializerMethodField()
    albums = AlbumSerializer(many=True, read_only=True)
    team = serializers.SerializerMethodField()
    studios = serializers.SerializerMethodField()
    rating_breakdown = serializers.SerializerMethodField()

    class Meta(CreatorProfileSerializer.Meta):
        fields = CreatorProfileSerializer.Meta.fields + [
            "packages",
            "albums",
            "team",
            "studios",
            "rating_breakdown",
        ]

    def get_rating_breakdown(self, profile: CreatorProfile) -> dict:
        """
        Average part ratings (D-062), each null until someone gave one, so
        a profile shows e.g. "Quality 4.8 · Communication 4.5 · On time 4.0".
        """
        averages = profile.reviews.aggregate(
            quality=Avg("quality"),
            communication=Avg("communication"),
            punctuality=Avg("punctuality"),
        )
        return {
            part: round(value, 1) if value is not None else None
            for part, value in averages.items()
        }

    def get_packages(self, profile: CreatorProfile) -> list[dict]:
        """Only active packages are shown to clients."""
        active = [package for package in profile.packages.all() if package.is_active]
        return PackageSerializer(active, many=True).data

    def get_team(self, profile: CreatorProfile) -> list[dict]:
        """
        Confirmed members and typed-in members of a studio.

        SECURITY/trust: invited-but-unconfirmed and declined members are
        never shown, so a studio can't advertise people who didn't agree.
        """
        if profile.kind != CreatorProfile.Kind.STUDIO:
            return []
        members = [
            member
            for member in profile.team.all()
            if member.status in (StudioMember.Status.ACTIVE, StudioMember.Status.LISTED)
            and (member.creator is None or member.creator.user.is_active)
        ]
        return PublicTeamMemberSerializer(members, many=True).data

    def get_studios(self, profile: CreatorProfile) -> list[dict]:
        """Studios this creator has confirmed they work with."""
        return [
            {
                "id": member.studio_id,
                "name": member.studio.display_name,
                "role": member.role,
            }
            for member in profile.studio_memberships.all()
            if member.status == StudioMember.Status.ACTIVE
            and member.studio.user.is_active
        ]
