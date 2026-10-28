"""
API views for sign-up and the signed-in user's own account.

Login and token refresh use SimpleJWT's ready-made views (see `urls.py`).
"""

from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .serializers import RegisterSerializer, UserSerializer


class RegisterView(generics.CreateAPIView):
    """
    POST /api/v1/auth/register/ : create a Client or Creator account.

    Returns the new user plus a JWT pair, so the app can sign the person in
    straight away without a second login request.
    """

    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]  # Anyone may sign up.

    def create(self, request: Request, *args, **kwargs) -> Response:
        """
        Validate input, create the user and issue tokens.

        Returns:
            201 with `user`, `access` and `refresh`; 400 on invalid input.
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "user": UserSerializer(user).data,
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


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
