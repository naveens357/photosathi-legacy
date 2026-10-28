"""
Auth routes, mounted at `/api/v1/auth/`.

    register/        POST  create account, returns JWT pair
    token/           POST  log in with email + password, returns JWT pair
    token/refresh/   POST  swap a refresh token for a new access token
    me/              GET, PATCH  the signed-in user's account
"""

from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import MeView, RegisterView

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="me"),
]
