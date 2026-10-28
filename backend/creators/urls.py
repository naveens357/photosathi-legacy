"""
Creator and category routes, mounted at `/api/v1/`.

    categories/        GET         active shoot categories (public)
    creators/          GET         list of creator profiles (public)
    creators/me/       GET, PATCH  the signed-in creator's own profile
    creators/<id>/     GET         one creator profile (public)
"""

from django.urls import path

from .views import (
    CategoryListView,
    CreatorProfileDetailView,
    CreatorProfileListView,
    MyCreatorProfileView,
)

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("creators/", CreatorProfileListView.as_view(), name="creator-list"),
    path("creators/me/", MyCreatorProfileView.as_view(), name="creator-me"),
    path(
        "creators/<int:pk>/",
        CreatorProfileDetailView.as_view(),
        name="creator-detail",
    ),
]
