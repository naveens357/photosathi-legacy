"""
Auth routes, mounted at `/api/v1/auth/`.

Website (httpOnly cookies, D-029):
    csrf/            GET   set the csrftoken cookie
    login/           POST  email + password; sets auth cookies
    refresh/         POST  new access cookie from the refresh cookie
    logout/          POST  clear auth cookies
    google/          POST  sign in or up with Google (D-030)

Apps and scripts (JSON tokens):
    token/           POST  log in with email + password, returns JWT pair
    token/refresh/   POST  swap a refresh token for a new access token

Both:
    register/        POST  create account (cookies + JWT pair)
    me/              GET, PATCH  the signed-in user's account
"""

from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AvatarView,
    CookieRefreshView,
    CsrfView,
    GoogleSignInView,
    LoginView,
    LogoutView,
    MeView,
    RegisterView,
    ThrottledTokenObtainPairView,
)

urlpatterns = [
    path("csrf/", CsrfView.as_view(), name="csrf"),
    path("login/", LoginView.as_view(), name="login"),
    path("refresh/", CookieRefreshView.as_view(), name="refresh"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("google/", GoogleSignInView.as_view(), name="google"),
    path("register/", RegisterView.as_view(), name="register"),
    path("token/", ThrottledTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="me"),
    path("me/avatar/", AvatarView.as_view(), name="me-avatar"),
]
