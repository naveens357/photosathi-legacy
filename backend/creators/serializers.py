"""
Serializers for categories and creator profiles.
"""

from rest_framework import serializers

from .choices import LANGUAGE_CHOICES
from .models import Category, CreatorProfile


class CategorySerializer(serializers.ModelSerializer):
    """A shoot category, as shown in dropdowns and filters."""

    class Meta:
        model = Category
        fields = ["id", "name", "slug"]


class CreatorProfileSerializer(serializers.ModelSerializer):
    """
    A creator profile for reading (public) and for the owner to edit.

    `specialisations` are written as category slugs (e.g. `["wedding"]`) so
    the web and mobile apps don't need to know database ids. They are read
    back as full category objects in `specialisation_details`.
    """

    display_name = serializers.SerializerMethodField()
    specialisations = serializers.SlugRelatedField(
        many=True,
        slug_field="slug",
        # Hidden categories can't be newly chosen.
        queryset=Category.objects.filter(is_active=True),
        required=False,
    )
    specialisation_details = CategorySerializer(
        source="specialisations", many=True, read_only=True
    )
    languages = serializers.ListField(
        child=serializers.ChoiceField(choices=LANGUAGE_CHOICES),
        required=False,
        max_length=len(LANGUAGE_CHOICES),
    )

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
            "updated_at",
        ]
        # SECURITY: only an admin can verify a creator (README §3, Admin).
        read_only_fields = ["id", "is_verified", "updated_at"]

    def get_display_name(self, profile: CreatorProfile) -> str:
        """Return the creator's full name, or the email's first part if unset."""
        full_name = profile.user.get_full_name()
        return full_name or profile.user.email.split("@")[0]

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
