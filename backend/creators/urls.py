"""
Creator and category routes, mounted at `/api/v1/`.

    categories/                GET         active shoot categories (public)
    categories/showcase/       GET         shoot types with cover + count
    videos/featured/           GET         newest portfolio videos
    choices/                   GET         districts, languages, rate types
    creators/                  GET         search creator profiles (public)
    creators/<id>/             GET         full profile with packages, albums
    creators/me/               GET, PATCH  the signed-in creator's profile
    creators/me/setup/         GET         what's left before being listed (D-045)
    creators/me/packages/      CRUD        own packages
    creators/me/albums/        CRUD        own portfolio albums
    creators/me/photos/        POST, DELETE  upload / remove photos
    creators/me/videos/        POST, DELETE  add / remove video links
    creators/me/team/          GET, POST, DELETE  a studio's team (D-025)
    creators/me/invitations/   GET; POST <id>/accept|decline/  studio invites
    favourites/                GET, POST; ids/; DELETE <id>/  saved creators (D-038)
"""

from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import (
    CategoryListView,
    CategoryShowcaseView,
    ChoicesView,
    CreatorProfileDetailView,
    CreatorProfileListView,
    FavouriteViewSet,
    FeaturedVideosView,
    MyAlbumViewSet,
    MyCreatorProfileView,
    MyInvitationViewSet,
    MyPackageViewSet,
    MyPhotoViewSet,
    MySetupView,
    MyTeamViewSet,
    MyVideoViewSet,
)

router = SimpleRouter()
router.register("favourites", FavouriteViewSet, basename="favourite")
router.register("creators/me/packages", MyPackageViewSet, basename="my-package")
router.register("creators/me/albums", MyAlbumViewSet, basename="my-album")
router.register("creators/me/photos", MyPhotoViewSet, basename="my-photo")
router.register("creators/me/videos", MyVideoViewSet, basename="my-video")
router.register("creators/me/team", MyTeamViewSet, basename="my-team")
router.register(
    "creators/me/invitations", MyInvitationViewSet, basename="my-invitation"
)

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path(
        "categories/showcase/",
        CategoryShowcaseView.as_view(),
        name="category-showcase",
    ),
    path("videos/featured/", FeaturedVideosView.as_view(), name="featured-videos"),
    path("choices/", ChoicesView.as_view(), name="choices"),
    path("creators/", CreatorProfileListView.as_view(), name="creator-list"),
    path("creators/me/", MyCreatorProfileView.as_view(), name="creator-me"),
    path("creators/me/setup/", MySetupView.as_view(), name="creator-setup"),
    path(
        "creators/<int:pk>/",
        CreatorProfileDetailView.as_view(),
        name="creator-detail",
    ),
] + router.urls
