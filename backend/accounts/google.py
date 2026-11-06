"""
Google Sign-In (D-030): check a Google ID token and find or create the
matching PhotoSathi account.

How it works: the website shows Google's own "Sign in with Google"
button. Google returns a signed ID token (a JWT) to the browser, which
sends it here. We verify the signature, audience (our client ID) and
expiry with Google's library, then trust the email Google confirmed.
No Google password ever reaches PhotoSathi.
"""

import logging
from urllib.parse import urlparse
from urllib.request import urlopen

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from django.db import transaction
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from rest_framework.exceptions import AuthenticationFailed, ValidationError

from creators.media import compress_avatar
from creators.models import CreatorProfile

from .models import User
from .sessions import end_all_sessions

logger = logging.getLogger(__name__)

SIGN_UP_ROLES = ("client", "creator", "studio")


class RoleRequired(Exception):
    """A first-time Google user hasn't said how they'll use PhotoSathi yet."""


def verify_google_token(credential: str) -> dict:
    """
    Verify a Google ID token and return its claims.

    Kept as its own function so tests can replace it without calling Google.

    Raises:
        AuthenticationFailed: the token is invalid, expired, for another
            app, or the email isn't verified by Google.
    """
    try:
        # D-076: allow 10 seconds of clock difference with Google. With
        # none, a server clock a second behind refuses fresh tokens as
        # "used too early".
        claims = id_token.verify_oauth2_token(
            credential,
            google_requests.Request(),
            settings.GOOGLE_CLIENT_ID,
            clock_skew_in_seconds=10,
        )
    except ValueError as error:
        raise AuthenticationFailed(
            "Google sign-in failed. Please try again."
        ) from error
    if not claims.get("email_verified"):
        raise AuthenticationFailed("Your Google email address isn't verified.")
    return claims


def claim_unverified_account(user: User) -> None:
    """
    SECURITY (D-053): the email's real owner takes over an unconfirmed account.

    Someone may have signed up with this address and a password of their
    own, without ever opening the confirmation email. Google has now
    proved who owns the address, so that password is removed and every
    session signed in with it is revoked; the owner can set a password
    later with "Forgot your password?".
    """
    user.email_verified = True
    user.set_unusable_password()
    user.save(update_fields=["email_verified", "password"])
    end_all_sessions(user)  # D-059: also closes their chat sockets.


@transaction.atomic
def user_from_google(claims: dict, role: str | None, business_name: str = "") -> User:
    """
    Return the account for a verified Google identity, creating it on
    first sign-in.

    Args:
        claims: verified token claims (`email`, `given_name`, ...).
        role: "client", "creator" or "studio"; needed only for new accounts.
        business_name: studio name when `role` is "studio".

    Raises:
        RoleRequired: new account without a valid role.
        ValidationError: a studio without a name.
        AuthenticationFailed: the account has been deactivated.
    """
    email = User.objects.normalize_email(claims["email"])
    user = User.objects.filter(email=email).first()
    if user is not None:
        # Google has confirmed this person owns the email, so signing in to
        # the existing account with it is safe.
        if not user.is_active:
            raise AuthenticationFailed("This account has been deactivated.")
        if not user.email_verified:
            claim_unverified_account(user)
        return user

    if role not in SIGN_UP_ROLES:
        raise RoleRequired
    if role == "studio" and not business_name.strip():
        raise ValidationError({"business_name": "Enter your studio's name."})

    # SECURITY: the public sign-up never grants Admin (same rule as D-013).
    user = User.objects.create_user(
        email,
        password=None,  # Google-only account: no PhotoSathi password.
        first_name=claims.get("given_name", "")[:150],
        last_name=claims.get("family_name", "")[:150],
        role=User.Role.CLIENT if role == "client" else User.Role.CREATOR,
    )
    if role == "studio":
        CreatorProfile.objects.create(
            user=user,
            kind=CreatorProfile.Kind.STUDIO,
            business_name=business_name.strip()[:120],
        )
    return user


# Google serves profile photos only from this domain; nothing else is
# fetched, so a forged `picture` claim can't make the server call
# arbitrary addresses (SSRF).
GOOGLE_PHOTO_HOST = ".googleusercontent.com"
GOOGLE_PHOTO_MAX_BYTES = 5 * 1024 * 1024


def copy_google_picture(user: User, picture_url: str | None) -> None:
    """
    Use the Google account's photo as the profile picture (D-041).

    Only when the person has no picture yet, so one they uploaded is never
    replaced. The photo is downloaded once and stored like an upload
    (square WebP, metadata removed), so visitors' browsers never load
    images from Google. Any failure is ignored: sign-in must still work.
    """
    if user.avatar or not picture_url:
        return
    parts = urlparse(picture_url)
    host = parts.hostname or ""
    if parts.scheme != "https" or not host.endswith(GOOGLE_PHOTO_HOST):
        return
    try:
        # Ask for a 400 px version (Google's "=s400" size suffix).
        url = picture_url.split("=")[0] + "=s400-c"
        with urlopen(
            url, timeout=5
        ) as response:  # noqa: S310 - https Google host checked above
            data = response.read(GOOGLE_PHOTO_MAX_BYTES + 1)
        if len(data) > GOOGLE_PHOTO_MAX_BYTES:
            return
        user.avatar.save("google.webp", compress_avatar(ContentFile(data)), save=True)
    except (OSError, DjangoValidationError):
        logger.warning("Couldn't copy the Google photo for user %s", user.pk)
