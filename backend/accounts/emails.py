"""
Verification and password-reset emails (D-053).

Both emails carry a one-time link to the website:
    <FRONTEND_URL>/verify-email?uid=<id>&token=<token>
    <FRONTEND_URL>/reset-password?uid=<id>&token=<token>

The tokens are Django's signed, expiring password-reset tokens (no table
needed). Each is tied to the state it changes, so it stops working once
used: the verification token includes `email_verified`, and the reset
token includes the password hash. Both expire after
`settings.PASSWORD_RESET_TIMEOUT` (a day).
"""

import logging
import threading

from django.conf import settings
from django.contrib.auth.tokens import (
    PasswordResetTokenGenerator,
    default_token_generator,
)
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from .models import User

logger = logging.getLogger(__name__)


class EmailVerificationTokenGenerator(PasswordResetTokenGenerator):
    """
    Tokens for "confirm your email" links.

    A different salt from password reset, so a reset token can never be
    used to verify an email (or the other way round).
    """

    key_salt = "photosathi.accounts.EmailVerificationTokenGenerator"

    def _make_hash_value(self, user: User, timestamp: int) -> str:
        """Include the email and its state, so the link is single-use."""
        return f"{user.pk}{user.email}{user.email_verified}{timestamp}"


verification_tokens = EmailVerificationTokenGenerator()
reset_tokens = default_token_generator


def _link(path: str, user: User, token: str) -> str:
    """A website link carrying the user's encoded id and a token."""
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    return f"{settings.FRONTEND_URL}{path}?uid={uid}&token={token}"


def user_from_uid(uid: str) -> User | None:
    """The active user an emailed `uid` points to, or None if it is junk."""
    try:
        pk = force_str(urlsafe_base64_decode(uid))
        return User.objects.get(pk=pk, is_active=True)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return None


def _send(user: User, template: str, link: str) -> bool:
    """
    Send one email built from `accounts/email/<template>_*.txt`.

    Returns:
        True if it was handed to the mail server. A failure is logged, not
        raised, so sign-up still succeeds and the person can ask again.
    """
    # SECURITY: no text the sign-up form controls (such as the name), so
    # nobody can send their own words to a stranger in a PhotoSathi email.
    context = {"link": link}
    subject = render_to_string(f"accounts/email/{template}_subject.txt", context)
    body = render_to_string(f"accounts/email/{template}_body.txt", context)
    try:
        send_mail(" ".join(subject.split()), body, None, [user.email])
    except Exception:  # SMTP, DNS or timeout errors all mean "try again".
        logger.exception("Could not send the %s email to user %s", template, user.pk)
        return False
    return True


def in_background(send, user: User) -> None:
    """
    Run `send(user)` on a short-lived thread, so the reply doesn't wait for
    the mail server. Tests run it straight away, so they can read the
    in-memory outbox.
    """
    if settings.TESTING:
        send(user)
    else:
        threading.Thread(target=send, args=(user,), daemon=True).start()


def send_verification_email(user: User) -> bool:
    """Email a "confirm your email address" link."""
    token = verification_tokens.make_token(user)
    return _send(user, "verify", _link("/verify-email", user, token))


def send_password_reset_email(user: User) -> bool:
    """Email a "choose a new password" link."""
    token = reset_tokens.make_token(user)
    return _send(user, "reset", _link("/reset-password", user, token))
