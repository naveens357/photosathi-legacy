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
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from creators.media import compress_avatar

from . import google
from .authentication import (
    REFRESH_COOKIE,
    clear_auth_cookies,
    enforce_csrf_for_browsers,
    set_auth_cookies,
)
from .models import User
from .serializers import RegisterSerializer, UserSerializer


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
    throttle_scope = "auth"  # D-051: stops sign-up spam.
    """
    POST /api/v1/auth/register/ : create a Client or Creator account and
    sign the person in straight away.
    """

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
        return signed_in_response(serializer.save(), status.HTTP_201_CREATED)


class LoginView(APIView):
    throttle_scope = "auth"  # D-051: stops password guessing.
    """POST /api/v1/auth/login/ : email + password; sets auth cookies (D-029)."""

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
    throttle_scope = "auth"
    """
    POST /api/v1/auth/google/ : sign in or sign up with Google (D-030).

    Body: `credential` (the ID token from Google's button), and for a new
    account `role` ("client", "creator" or "studio") plus `business_name`
    for studios. A new person without a role gets 400 with
    `{"code": "role_required"}`, and the website asks them to choose.
    """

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
