"""
Serializers that turn User objects into JSON and validate sign-up input.
"""

from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    """
    Public view of the signed-in user, used by `/auth/me/`.

    `email` and `role` are read-only: changing the login email needs a
    verification flow (later), and SECURITY: a user must never be able to
    promote themselves, e.g. from Client to Admin.
    """

    creator_kind = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "role",
            "creator_kind",
            "avatar",
            "date_joined",
        ]
        read_only_fields = ["id", "email", "role", "date_joined"]

    def get_avatar(self, user: User) -> str | None:
        """Picture path (front ends add the host), or None (D-041)."""
        return user.avatar.url if user.avatar else None

    def get_creator_kind(self, user: User) -> str | None:
        """
        "individual" or "studio" for creators (D-025), None otherwise.

        Lets the front ends show studio-only pages (team, hiring) without a
        second request.
        """
        profile = getattr(user, "creator_profile", None) if user.is_creator else None
        return profile.kind if profile else None


class RegisterSerializer(serializers.ModelSerializer):
    """
    Validates a sign-up request and creates the account.

    The person picks Client or Creator at sign-up (README §3).
    """

    password = serializers.CharField(
        write_only=True, style={"input_type": "password"}, trim_whitespace=False
    )
    # SECURITY: only these two roles can be self-chosen. Admins are made by
    # an existing admin or `createsuperuser`, never through the public API.
    role = serializers.ChoiceField(
        choices=[User.Role.CLIENT, User.Role.CREATOR], default=User.Role.CLIENT
    )

    class Meta:
        model = User
        fields = ["email", "password", "first_name", "last_name", "role"]

    def validate_email(self, value: str) -> str:
        """
        Normalise the email and reject one already in use.

        Args:
            value: email as typed.

        Returns:
            The lower-cased email.

        Raises:
            ValidationError: another account already uses this email.
        """
        email = User.objects.normalize_email(value)
        if User.objects.filter(email=email).exists():
            raise serializers.ValidationError("An account with this email exists.")
        return email

    def validate(self, attrs: dict) -> dict:
        """
        Run Django's password rules (length, common, numeric, similarity).

        Why here and not in `validate_password`: the similarity check needs
        the email and names, which are only available together at this point.

        Raises:
            ValidationError: the password fails a rule.
        """
        candidate = User(
            email=attrs.get("email", ""),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        try:
            password_validation.validate_password(attrs["password"], candidate)
        except DjangoValidationError as error:
            # Re-raise as DRF's error type so the API returns a clean 400.
            raise serializers.ValidationError(
                {"password": list(error.messages)}
            ) from error
        return attrs

    def create(self, validated_data: dict) -> User:
        """Create the user through the manager so the password is hashed."""
        return User.objects.create_user(**validated_data)
