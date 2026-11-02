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
    # D-071: False for accounts made with Google, so the change-password
    # form doesn't ask for a current password they never had.
    has_password = serializers.SerializerMethodField()

    def get_has_password(self, user: User) -> bool:
        """Whether the account has a password of its own."""
        return user.has_usable_password()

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
            "business_name",
            "business_type",
            "has_password",
            "date_joined",
            "email_verified",
        ]
        read_only_fields = ["id", "email", "role", "date_joined", "email_verified"]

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
        """
        Create the user through the manager so the password is hashed.

        The account starts unverified until the emailed link is opened
        (D-053).
        """
        return User.objects.create_user(**validated_data, email_verified=False)


class NewPasswordSerializer(serializers.Serializer):
    """
    A password-reset link plus the new password (D-053).

    Fields:
        uid, token: from the emailed link.
        password: checked with Django's password rules for this user.
    """

    uid = serializers.CharField(max_length=64)
    token = serializers.CharField(max_length=128)
    password = serializers.CharField(max_length=128, trim_whitespace=False)

    def check_password_rules(self, user: User) -> str:
        """
        Run the same password rules as sign-up, for this user.

        Raises:
            ValidationError: the password fails a rule.
        """
        password = self.validated_data["password"]
        try:
            password_validation.validate_password(password, user)
        except DjangoValidationError as error:
            raise serializers.ValidationError(
                {"password": list(error.messages)}
            ) from error
        return password


class ChangePasswordSerializer(serializers.Serializer):
    """
    A signed-in person changing their password (D-071).

    Fields:
        current_password: required when the account has a password; an
            account made with Google (no password yet) can set one
            without it.
        password: the new password, checked with the sign-up rules.
    """

    current_password = serializers.CharField(
        max_length=128, trim_whitespace=False, required=False, allow_blank=True
    )
    password = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate(self, attrs: dict) -> dict:
        """
        Check the current password and the new one's strength.

        Raises:
            ValidationError: wrong current password, or a weak new one.
        """
        user = self.context["request"].user
        if user.has_usable_password() and not user.check_password(
            attrs.get("current_password", "")
        ):
            raise serializers.ValidationError(
                {"current_password": "That isn't your current password."}
            )
        try:
            password_validation.validate_password(attrs["password"], user)
        except DjangoValidationError as error:
            raise serializers.ValidationError(
                {"password": list(error.messages)}
            ) from error
        return attrs
