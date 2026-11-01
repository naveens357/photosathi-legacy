"""
`python manage.py admin_2fa <email>`: give an admin an authenticator-app
code for the admin site (D-059).

Prints a setup key to type into Google Authenticator, Microsoft
Authenticator or similar (or the otpauth:// link for apps that accept
one). Run it on the server's own terminal: the key is a secret, so it is
never shown on a web page or stored anywhere else. Running it again
replaces the old device, for a lost phone.
"""

from base64 import b32encode

from django.core.management.base import BaseCommand, CommandError
from django_otp.plugins.otp_totp.models import TOTPDevice

from accounts.models import User


class Command(BaseCommand):
    """Create (or replace) an admin's authenticator-app device."""

    help = "Set up an authenticator app for an admin's two-step sign-in (D-059)."

    def add_arguments(self, parser) -> None:
        """The admin's email address."""
        parser.add_argument("email")

    def handle(self, *args, email: str, **options) -> None:
        """
        Replace the admin's devices with a new confirmed one and print its key.

        Raises:
            CommandError: no staff account with that email.
        """
        user = User.objects.filter(email__iexact=email, is_staff=True).first()
        if user is None:
            raise CommandError(f"No admin account with the email {email}.")
        TOTPDevice.objects.filter(user=user).delete()
        device = TOTPDevice.objects.create(user=user, name="Authenticator app")
        # The key in the base32 form authenticator apps expect.
        key = b32encode(device.bin_key).decode()
        self.stdout.write("Add this key to your authenticator app (time-based):")
        self.stdout.write(f"  {key}")
        self.stdout.write(f"Or open this link on the phone: {device.config_url}")
        self.stdout.write(
            "Then log in at /admin/ with your password and the 6-digit code."
        )
