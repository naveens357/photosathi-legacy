"""
Google Sign-In (D-030): check a Google ID token and find or create the
matching PhotoSathi account.

How it works: the website shows Google's own "Sign in with Google"
button. Google returns a signed ID token (a JWT) to the browser, which
sends it here. We verify the signature, audience (our client ID) and
expiry with Google's library, then trust the email Google confirmed.
No Google password ever reaches PhotoSathi.
"""

from django.conf import settings
from django.db import transaction
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from rest_framework.exceptions import AuthenticationFailed, ValidationError

from creators.models import CreatorProfile

from .models import User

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
        claims = id_token.verify_oauth2_token(
            credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID
        )
    except ValueError as error:
        raise AuthenticationFailed(
            "Google sign-in failed. Please try again."
        ) from error
    if not claims.get("email_verified"):
        raise AuthenticationFailed("Your Google email address isn't verified.")
    return claims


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
