"""
API views for shoot categories and creator profiles.

Public endpoints (browse without logging in) and the creator's own
profile editor live here. Search filters arrive in Sprint 2.
"""

from rest_framework import generics
from rest_framework.permissions import AllowAny

from accounts.models import User
from accounts.permissions import IsCreator

from .models import Category, CreatorProfile
from .serializers import CategorySerializer, CreatorProfileSerializer


class CategoryListView(generics.ListAPIView):
    """
    GET /api/v1/categories/ : active shoot categories.

    Public, because sign-up and search forms need the list before login.
    """

    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    pagination_class = None  # A short list; the apps want all of it at once.
    queryset = Category.objects.filter(is_active=True)


def public_profiles():
    """
    Return the profiles that anyone may see.

    SECURITY: hides profiles of deactivated accounts and of users whose
    role was changed away from Creator, so a banned creator disappears
    from the site straight away.
    """
    return (
        CreatorProfile.objects.filter(
            user__is_active=True, user__role=User.Role.CREATOR
        )
        .select_related("user")
        .prefetch_related("specialisations")
    )


class CreatorProfileListView(generics.ListAPIView):
    """GET /api/v1/creators/ : paginated list of public creator profiles."""

    serializer_class = CreatorProfileSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        """
        All public profiles, newest first.

        TODO(veen): add category, district, budget, rating and photo/video
        filters in Sprint 2 (README §3, search).
        """
        return public_profiles()


class CreatorProfileDetailView(generics.RetrieveAPIView):
    """GET /api/v1/creators/<id>/ : one public creator profile."""

    serializer_class = CreatorProfileSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        """Only public profiles can be looked up; others return 404."""
        return public_profiles()


class MyCreatorProfileView(generics.RetrieveUpdateAPIView):
    """
    GET / PATCH /api/v1/creators/me/ : the signed-in creator's own profile.

    The profile is created empty the first time it is opened, so sign-up
    stays one simple step and no creator is ever left without a profile.
    """

    serializer_class = CreatorProfileSerializer
    # SECURITY: only Creators have a profile to edit.
    permission_classes = [IsCreator]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self) -> CreatorProfile:
        """
        Return the requesting creator's profile, creating it if missing.

        SECURITY: always the request user's own profile, so one creator can
        never edit another's.
        """
        profile, _created = CreatorProfile.objects.get_or_create(user=self.request.user)
        return profile
