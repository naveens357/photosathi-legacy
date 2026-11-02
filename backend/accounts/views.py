"""
API views for sign-up, log in/out and the signed-in user's own account.

The website signs in through `login/`, `refresh/` and `logout/`, which
keep tokens in httpOnly cookies (D-029). Apps and scripts can still use
SimpleJWT's `token/` and `token/refresh/`, which return tokens as JSON.
"""

from django.conf import settings
from django.contrib.auth import authenticate
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from creators.media import compress_avatar

from . import google
from .authentication import (
    ACCESS_COOKIE,
    REFRESH_COOKIE,
    clear_auth_cookies,
    enforce_csrf_for_browsers,
    set_auth_cookies,
)
from .emails import (
    in_background,
    reset_tokens,
    send_password_reset_email,
    send_verification_email,
    user_from_uid,
    verification_tokens,
)
from .models import User
from .serializers import (
    ChangePasswordSerializer,
    NewPasswordSerializer,
    RegisterSerializer,
    UserSerializer,
)
from .sessions import close_sockets, end_all_sessions

BAD_LINK = "This link is invalid or has expired. Ask for a new one."


class SignUpEmailThrottle(SimpleRateThrottle):
    """Sign-ups per IP per hour (D-053), on top of the per-minute "auth" limit."""

    scope = "signup"

    def get_cache_key(self, request: Request, view) -> str:
        """One bucket per IP address."""
        return self.cache_format % {
            "scope": self.scope,
            "ident": self.get_ident(request),
        }


def signed_in_response(user, http_status: int = status.HTTP_200_OK) -> Response:
    """
    The response after a successful sign-in or sign-up.

    Sets the httpOnly cookies for the website and also returns the tokens
    in the body for apps that can't use cookies (D-029).
    """
    refresh = RefreshToken.for_user(user)
    response = Response(
        {
            "user": UserSerializer(user).data,
            "access": str(refresh.access_token),
            "refresh": str(refresh),
        },
        status=http_status,
    )
    set_auth_cookies(response, refresh)
    return response


@method_decorator(ensure_csrf_cookie, name="get")
class CsrfView(APIView):
    """
    GET /api/v1/auth/csrf/ : sets the readable `csrftoken` cookie.

    The website calls this once on load, then copies the cookie into the
    `X-CSRFToken` header of every POST/PATCH/DELETE (D-029).
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request: Request) -> Response:
        """Return 204; the cookie is the useful part."""
        return Response(status=status.HTTP_204_NO_CONTENT)


class RegisterView(generics.CreateAPIView):
    """
    POST /api/v1/auth/register/ : create a Client or Creator account and
    sign the person in straight away. A link to confirm the email address
    is emailed at the same time (D-053).
    """

    throttle_scope = "auth"  # D-051: stops sign-up spam.
    # D-053: each sign-up sends an email, so it also counts against an
    # hourly limit per IP, protecting inboxes and the daily sending limit.
    throttle_classes = [*api_settings.DEFAULT_THROTTLE_CLASSES, SignUpEmailThrottle]

    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]  # Anyone may sign up.
    authentication_classes = []

    def create(self, request: Request, *args, **kwargs) -> Response:
        """
        Validate input, create the user and sign them in.

        Returns:
            201 with `user`, `access` and `refresh` (and auth cookies);
            400 on invalid input.
        """
        enforce_csrf_for_browsers(request)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        send_verification_email(user)
        return signed_in_response(user, status.HTTP_201_CREATED)


class LoginView(APIView):
    """POST /api/v1/auth/login/ : email + password; sets auth cookies (D-029)."""

    throttle_scope = "auth"  # D-051: stops password guessing.

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request: Request) -> Response:
        """
        Returns:
            200 with the user (and cookies), or 401 for a wrong email or
            password or an inactive account.
        """
        # SECURITY: CSRF applies to login too, so another site can't sign a
        # visitor into an attacker's account ("login CSRF").
        enforce_csrf_for_browsers(request)
        user = authenticate(
            request,
            username=str(request.data.get("email", "")).strip().lower(),
            password=request.data.get("password", ""),
        )
        if user is None:
            return Response(
                {"detail": "Email or password is wrong."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        return signed_in_response(user)


class CookieRefreshView(APIView):
    """
    POST /api/v1/auth/refresh/ : swap the refresh cookie for a new access
    cookie, keeping the website signed in for up to 7 days.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request: Request) -> Response:
        """
        Returns:
            204 with a new access cookie, or 401 (cookies cleared) when the
            refresh cookie is missing or expired.
        """
        enforce_csrf_for_browsers(request)
        try:
            refresh = RefreshToken(request.COOKIES.get(REFRESH_COOKIE, ""))
        except TokenError:
            response = Response(
                {"detail": "Please log in again."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_auth_cookies(response)
            return response
        response = Response(status=status.HTTP_204_NO_CONTENT)
        set_auth_cookies(response, refresh)
        return response


def close_this_devices_sockets(request: Request) -> None:
    """
    Close the chat sockets opened with this device's access token (D-059).

    The token comes from the website's cookie or an app's Authorization
    header. An invalid or expired one is ignored: its sockets have
    already closed themselves at expiry.
    """
    header = request.headers.get("Authorization", "")
    raw = request.COOKIES.get(ACCESS_COOKIE) or header.removeprefix("Bearer ").strip()
    if not raw:
        return
    try:
        token = AccessToken(raw)
    except TokenError:
        return
    close_sockets(token["user_id"], token["jti"])


class LogoutView(APIView):
    """POST /api/v1/auth/logout/ : clear the auth cookies."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request: Request) -> Response:
        """
        Always succeeds; logging out twice is harmless.

        SECURITY (D-051): the refresh token (the website's cookie, or an
        app's `refresh` in the body) is revoked, so a copy of it can't
        be used to sign back in.
        """
        raw = request.COOKIES.get(REFRESH_COOKIE) or str(
            request.data.get("refresh", "")
        )
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except TokenError:
                pass  # Already expired or revoked.
        close_this_devices_sockets(request)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_auth_cookies(response)
        return response


class ThrottledTokenObtainPairView(TokenObtainPairView):
    """App sign-in (POST /auth/token/), rate limited like the website's (D-051)."""

    throttle_scope = "auth"


class MeView(generics.RetrieveUpdateAPIView):
    """
    GET / PATCH /api/v1/auth/me/ : read or edit the signed-in user's account.

    SECURITY: always returns `request.user`, so nobody can read or edit
    another person's account through this endpoint.
    """

    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        """Return the user making the request."""
        return self.request.user


class GoogleSignInView(APIView):
    """
    POST /api/v1/auth/google/ : sign in or sign up with Google (D-030).

    Body: `credential` (the ID token from Google's button), and for a new
    account `role` ("client", "creator" or "studio") plus `business_name`
    for studios. A new person without a role gets 400 with
    `{"code": "role_required"}`, and the website asks them to choose.
    """

    throttle_scope = "auth"  # D-051

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request: Request) -> Response:
        """
        Returns:
            200 (existing account) or 201 (new account), signed in.

        Raises:
            503: Google Sign-In isn't configured on this server.
        """
        if not settings.GOOGLE_CLIENT_ID:
            return Response(
                {"detail": "Google sign-in isn't set up on this server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        enforce_csrf_for_browsers(request)
        claims = google.verify_google_token(str(request.data.get("credential", "")))
        existed = User.objects.filter(
            email=User.objects.normalize_email(claims["email"])
        ).exists()
        try:
            user = google.user_from_google(
                claims,
                request.data.get("role"),
                str(request.data.get("business_name", "")),
            )
        except google.RoleRequired:
            return Response(
                {"code": "role_required", "email": claims["email"]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        google.copy_google_picture(user, claims.get("picture"))
        return signed_in_response(
            user, status.HTTP_200_OK if existed else status.HTTP_201_CREATED
        )


class AvatarView(APIView):
    """
    POST   /api/v1/auth/me/avatar/  upload a profile picture or studio logo
                                    (multipart field `image`, D-041)
    DELETE /api/v1/auth/me/avatar/  remove it

    Every role can set one. The upload is cropped to a square WebP with
    location data removed before it is stored.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request: Request) -> Response:
        """Replace the picture; returns the updated account."""
        upload = request.FILES.get("image")
        if upload is None:
            raise ValidationError({"image": "Choose a picture to upload."})
        try:
            picture = compress_avatar(upload)
        except DjangoValidationError as error:
            raise ValidationError({"image": error.messages}) from error
        user = request.user
        old = user.avatar.name if user.avatar else None
        user.avatar.save(picture.name, picture, save=True)
        if old:
            # Remove the previous file so replaced pictures don't pile up.
            user.avatar.storage.delete(old)
        return Response(UserSerializer(user).data)

    def delete(self, request: Request) -> Response:
        """Remove the picture and its file."""
        user = request.user
        if user.avatar:
            user.avatar.delete(save=True)
        return Response(UserSerializer(user).data)


class VerifyEmailView(APIView):
    """
    POST /api/v1/auth/verify-email/ : confirm an email address (D-053).

    Body: `uid` and `token` from the emailed link. Works signed in or not,
    so the link can be opened on any device.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "auth"  # Stops guessing tokens.

    def post(self, request: Request) -> Response:
        """
        Returns:
            200 when confirmed; 400 for a wrong, used or expired link.
        """
        enforce_csrf_for_browsers(request)
        user = user_from_uid(str(request.data.get("uid", "")))
        token = str(request.data.get("token", ""))
        if user is not None and user.email_verified:
            # Opened twice, or confirmed by a password reset in the meantime.
            return Response({"detail": "Your email is already confirmed."})
        if user is None or not verification_tokens.check_token(user, token):
            raise ValidationError({"detail": BAD_LINK})
        user.email_verified = True
        user.save(update_fields=["email_verified"])
        return Response({"detail": "Thanks, your email is confirmed."})


class ResendVerificationView(APIView):
    """POST /api/v1/auth/verify-email/resend/ : email a new link (D-053)."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "email"  # A few an hour, so inboxes can't be flooded.

    def post(self, request: Request) -> Response:
        """
        Returns:
            200 when sent or already confirmed; 503 if the mail server failed.
        """
        user = request.user
        if user.email_verified:
            return Response({"detail": "Your email is already confirmed."})
        if not send_verification_email(user):
            return Response(
                {"detail": "We couldn't send the email just now. Try again soon."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"detail": f"We sent a new link to {user.email}."})


class PasswordResetView(APIView):
    """
    POST /api/v1/auth/password-reset/ : email a reset link (D-053).

    Body: `email`. SECURITY: the reply is the same whether or not an
    account uses that email, so this can't be used to find accounts.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "email"

    def post(self, request: Request) -> Response:
        """Always 200 with the same message (400 only for a blank email)."""
        enforce_csrf_for_browsers(request)
        email = User.objects.normalize_email(str(request.data.get("email", ""))[:254])
        if not email:
            raise ValidationError({"email": "Enter your email address."})
        user = User.objects.filter(email=email, is_active=True).first()
        if user is not None:
            # SECURITY: sent in the background, so a known email doesn't
            # take longer to answer than an unknown one.
            in_background(send_password_reset_email, user)
        return Response(
            {
                "detail": "If an account uses that email, we've sent it a link "
                "to choose a new password. Check your inbox and spam folder."
            }
        )


class ChangePasswordView(APIView):
    """
    POST /api/v1/auth/password/ {"current_password", "password"}: change
    the signed-in person's password (D-071).

    SECURITY: the current password is required (unless the account was
    made with Google and has none), the new one must pass the sign-up
    rules, attempts are rate limited like logins, and every other session
    is signed out (refresh tokens revoked, chat sockets closed). This
    device gets fresh tokens so it stays signed in.
    """

    throttle_scope = "auth"  # D-051: stops guessing the current password.
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        """
        Returns:
            200 with the user and new tokens; 400 with field errors.
        """
        enforce_csrf_for_browsers(request)
        serializer = ChangePasswordSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=["password"])
        end_all_sessions(user)
        return signed_in_response(user)


class PasswordResetConfirmView(APIView):
    """
    POST /api/v1/auth/password-reset/confirm/ : set a new password (D-053).

    Body: `uid` and `token` from the emailed link, and `password`.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "auth"  # Stops guessing tokens.

    def post(self, request: Request) -> Response:
        """
        Set the password, then sign the account out everywhere.

        Opening the link also proves the email, so the account becomes
        verified. SECURITY: every refresh token is revoked, so anyone
        signed in with the old password is logged out once their 30-minute
        access token runs out.

        Returns:
            200 when changed; 400 for a bad link or a weak password.
        """
        enforce_csrf_for_browsers(request)
        serializer = NewPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = user_from_uid(serializer.validated_data["uid"])
        token = serializer.validated_data["token"]
        if user is None or not reset_tokens.check_token(user, token):
            raise ValidationError({"detail": BAD_LINK})
        user.set_password(serializer.check_password_rules(user))
        user.email_verified = True
        user.save(update_fields=["password", "email_verified"])
        end_all_sessions(user)  # D-051, D-059: also closes chat sockets.
        return Response(
            {"detail": "Your password is changed. Log in with the new one."}
        )
