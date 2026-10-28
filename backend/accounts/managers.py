"""
User manager for PhotoSathi's email-based login.

Django's default manager expects a username. PhotoSathi logs people in by
email instead (D-013), so user creation is redefined here.
"""

from django.contrib.auth.base_user import BaseUserManager


class UserManager(BaseUserManager):
    """Creates users and superusers identified by email."""

    use_in_migrations = True

    @classmethod
    def normalize_email(cls, email: str | None) -> str:
        """
        Lower-case the whole email address.

        Why: Django only lower-cases the domain, so `Ram@x.com` and
        `ram@x.com` would become two accounts. People don't expect that.

        Args:
            email: the address as typed.

        Returns:
            The trimmed, lower-cased address ("" if none given).
        """
        return (email or "").strip().lower()

    def _create_user(self, email: str, password: str | None, **extra_fields):
        """
        Save a new user with a hashed password.

        Args:
            email: login email (required).
            password: raw password; hashed before saving. None makes the
                account unusable for password login (e.g. Google Sign-In later).
            **extra_fields: any other model fields, such as `role`.

        Returns:
            The saved User.

        Raises:
            ValueError: no email was given.
        """
        if not email:
            raise ValueError("Users must have an email address.")
        user = self.model(email=self.normalize_email(email), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email: str, password: str | None = None, **extra_fields):
        """
        Create a normal (non-staff) user. Role defaults to Client.

        Args:
            email: login email.
            password: raw password.
            **extra_fields: other model fields.

        Returns:
            The saved User.
        """
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email: str, password: str | None = None, **extra_fields):
        """
        Create a superuser, used by `manage.py createsuperuser`.

        Superusers always get the Admin role so role checks in the API agree
        with Django's own staff flags.

        Args:
            email: login email.
            password: raw password.
            **extra_fields: other model fields.

        Returns:
            The saved User.

        Raises:
            ValueError: the caller tried to make a superuser without staff
                or superuser flags.
        """
        from .models import User  # Local import: models imports this module.

        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.ADMIN)
        if extra_fields["is_staff"] is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields["is_superuser"] is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        return self._create_user(email, password, **extra_fields)
