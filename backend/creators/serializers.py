"""
Serializers for categories, creator profiles, packages and portfolios.
"""

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .choices import LANGUAGE_CHOICES
from .media import compress_portfolio_image, video_embed_url
from .models import Album, Category, CreatorProfile, Package, Photo, Video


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
            "is_active",
        ]

    def validate_price_npr(self, value: int) -> int:
        """
        Reject prices of zero.

        Raises:
            ValidationError: the price is below NPR 1.
        """
        if value < 1:
            raise serializers.ValidationError("Price must be at least NPR 1.")
        return value


class PhotoSerializer(serializers.ModelSerializer):
    """A compressed portfolio photo, as shown in galleries."""

    image = MediaUrlField(read_only=True)
    thumbnail = MediaUrlField(read_only=True)

    class Meta:
        model = Photo
        fields = ["id", "album", "image", "thumbnail", "width", "height", "caption"]
        read_only_fields = ["width", "height"]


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
            "gear",
            "languages",
            "is_verified",
            "starting_price_npr",
            "average_rating",
            "review_count",
            "cover_thumbnail",
            "updated_at",
        ]
        # SECURITY: only an admin can verify a creator (README §3, Admin).
        read_only_fields = ["id", "is_verified", "updated_at"]

    def get_display_name(self, profile: CreatorProfile) -> str:
        """Return the creator's full name, or the email's first part if unset."""
        full_name = profile.user.get_full_name()
        return full_name or profile.user.email.split("@")[0]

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
        """URL of the newest portfolio thumbnail, used as the search card image."""
        name = getattr(profile, "cover_thumbnail", None)
        if not name:
            return None
        return Photo._meta.get_field("thumbnail").storage.url(name)

    def validate_languages(self, value: list[str]) -> list[str]:
        """Drop duplicates while keeping the order the creator chose."""
        return list(dict.fromkeys(value))

    def validate(self, attrs: dict) -> dict:
        """
        Make sure the creator offers at least photo or video.

        Why: a profile offering neither would show up in no search filter
        and can't be booked for anything.

        Raises:
            ValidationError: both `offers_photo` and `offers_video` are False.
        """
        instance = self.instance
        offers_photo = attrs.get(
            "offers_photo", getattr(instance, "offers_photo", True)
        )
        offers_video = attrs.get(
            "offers_video", getattr(instance, "offers_video", False)
        )
        if not (offers_photo or offers_video):
            raise serializers.ValidationError(
                "Offer at least one service: photo or video."
            )
        return attrs


class CreatorProfileDetailSerializer(CreatorProfileSerializer):
    """The full public profile page: profile plus packages and albums."""

    packages = serializers.SerializerMethodField()
    albums = AlbumSerializer(many=True, read_only=True)

    class Meta(CreatorProfileSerializer.Meta):
        fields = CreatorProfileSerializer.Meta.fields + ["packages", "albums"]

    def get_packages(self, profile: CreatorProfile) -> list[dict]:
        """Only active packages are shown to clients."""
        active = [package for package in profile.packages.all() if package.is_active]
        return PackageSerializer(active, many=True).data
