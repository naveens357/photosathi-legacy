"""
Django settings for the PhotoSathi API.

All secrets and machine-specific values come from environment variables
(see `.env.example`), so the same code runs in Docker, CI and production
without edits and no secret is ever committed.
"""

import os
import sys
from datetime import timedelta
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def env(name: str, default: str | None = None) -> str:
    """
    Read a required setting from the environment.

    Args:
        name: the environment variable name.
        default: value to use when the variable is unset; None means required.

    Returns:
        The variable's value as a string.

    Raises:
        ImproperlyConfigured: the variable is unset and has no default.
    """
    value = os.environ.get(name, default)
    if value is None:
        raise ImproperlyConfigured(f"Set the {name} environment variable.")
    return value


SECRET_KEY = env("DJANGO_SECRET_KEY")
DEBUG = env("DJANGO_DEBUG", "False").lower() == "true"

# D-059: the admin site asks for a code from an authenticator app as well
# as the password. On by default outside development; set ADMIN_2FA=true
# in .env to try it locally (set up with `manage.py admin_2fa <email>`).
ADMIN_2FA = env("ADMIN_2FA", str(not DEBUG)).lower() == "true"
# True while `manage.py test` runs (used to relax rate limits there).
TESTING = len(sys.argv) > 1 and sys.argv[1] == "test"
ALLOWED_HOSTS = [h.strip() for h in env("DJANGO_ALLOWED_HOSTS", "").split(",") if h]
# D-076: Docker's health check calls the API from inside its own container.
ALLOWED_HOSTS.append("localhost")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Postgres-only fields and lookups (array fields, full-text search).
    "django.contrib.postgres",
    "rest_framework",
    # Lets a logged-out refresh token be revoked (D-051).
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "channels",
    # Two-step sign-in for the admin site (D-059).
    "django_otp",
    "django_otp.plugins.otp_totp",
    "accounts",
    "creators",
    "bookings",
    "reviews",
    "chat",
    "projects",
    "assistant",
    "business",
    "moderation",
    "notifications",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    # Must sit above CommonMiddleware so CORS headers are on every reply.
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    # Marks whether the admin passed the authenticator-app step (D-059).
    "django_otp.middleware.OTPMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# PostgreSQL only, also in tests, so full-text search and constraints behave
# exactly as in production (D-003).
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB"),
        "USER": env("POSTGRES_USER"),
        "PASSWORD": env("POSTGRES_PASSWORD"),
        "HOST": env("POSTGRES_HOST", "localhost"),
        "PORT": env("POSTGRES_PORT", "5432"),
        "OPTIONS": {
            # D-076: a down database fails a request in 5 seconds instead
            # of hanging it, and no single query may run for over 30.
            "connect_timeout": 5,
            "options": "-c statement_timeout=30000",
            # D-076: a small pool of open connections is reused instead of
            # opening a new one (about 20-50 ms) on every request. Django's
            # own pool is the one that works under ASGI (D-052), where
            # persistent connections (CONN_MAX_AGE) must stay off.
            "pool": {"min_size": 2, "max_size": 10, "timeout": 10},
        },
    }
}

# Custom user with email login and a role (D-013). Must be set before the
# first migration; Django cannot switch user models later without pain.
AUTH_USER_MODEL = "accounts.User"

# D-071: passwords are stored only as one-way hashes, never as typed.
# Argon2id (winner of the Password Hashing Competition, Django's
# recommendation) is used for new and changed passwords; the PBKDF2
# hashes made before stay valid and are re-hashed with Argon2 the next
# time each person logs in.
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.ScryptPasswordHasher",
]

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation."
        "UserAttributeSimilarityValidator"
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kathmandu"  # Booking dates are shown in Nepal time.
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Compressed portfolio photos live on the server's own disk (D-005, D-006).
# Swapping in a cloud bucket later only changes the storage setting.
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# SECURITY: only the PhotoSathi web app may call the API from a browser.
# Tokens travel in the Authorization header, not cookies, so no
# credentials are shared cross-site (D-021).
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in env("CORS_ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]

# The website sends its auth cookies to the API (D-029). Only the origins
# above may do so, and they must pass the CSRF check on unsafe requests.
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS
# The page reads this cookie to send the X-CSRFToken header, so it can't
# be httpOnly; it is useless to other sites, which can't read it.
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SECURE = env("AUTH_COOKIE_SECURE", "False").lower() == "true"
# Auth cookies: Secure (HTTPS-only) in production; Domain lets the web app
# and API share them when they run on sub-domains (e.g. ".photosathi.np").
AUTH_COOKIE_SECURE = CSRF_COOKIE_SECURE
AUTH_COOKIE_DOMAIN = env("AUTH_COOKIE_DOMAIN", "")
CSRF_COOKIE_DOMAIN = AUTH_COOKIE_DOMAIN or None

# Production hardening (D-031). Nginx/the load balancer terminates HTTPS
# and tells Django via X-Forwarded-Proto.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
if not DEBUG:
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SESSION_COOKIE_SECURE = AUTH_COOKIE_SECURE
    SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
    X_FRAME_OPTIONS = "SAMEORIGIN"
    if AUTH_COOKIE_SECURE:
        # D-051: browsers remember to use HTTPS only, for a year.
        SECURE_HSTS_SECONDS = 31_536_000

# D-077: optional language model for the assistant. Any service with an
# OpenAI-style /chat/completions API works (Groq, OpenRouter, Gemini,
# DeepSeek, or Ollama at http://host.docker.internal:11434/v1). Empty
# means the built-in rule-based engine answers on its own.
AI_API_URL = env("AI_API_URL", "")
AI_API_KEY = env("AI_API_KEY", "")
AI_MODEL = env("AI_MODEL", "")

# Google Sign-In (D-030): the OAuth client ID from Google Cloud Console.
# Empty means the feature is switched off.
GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID", "")

# Email (D-053): verification and password-reset links. With no
# EMAIL_HOST_USER the emails are printed in the backend log, so the links
# work locally without an account. For Gmail, set EMAIL_HOST_USER to the
# address and EMAIL_HOST_PASSWORD to a Google "app password".
EMAIL_HOST_USER = env("EMAIL_HOST_USER", "")
if EMAIL_HOST_USER:
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_HOST = env("EMAIL_HOST", "smtp.gmail.com")
    EMAIL_PORT = int(env("EMAIL_PORT", "587"))
    EMAIL_USE_TLS = True
    EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", "")
else:
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
DEFAULT_FROM_EMAIL = env(
    "DEFAULT_FROM_EMAIL", f"PhotoSathi <{EMAIL_HOST_USER or 'no-reply@localhost'}>"
)
EMAIL_TIMEOUT = 15  # Seconds; a stuck mail server must not hang sign-up.
# Links in emails open the website, for app users too.
FRONTEND_URL = env("FRONTEND_URL", "http://localhost:3000").rstrip("/")
# Verification and reset links stop working after a day. Each also stops
# once used, because the token is tied to the state it changes.
PASSWORD_RESET_TIMEOUT = 60 * 60 * 24

# Channels: Redis passes chat messages between server processes (D-019).
# Without REDIS_URL (e.g. a quick local test) an in-memory layer is used,
# which only works inside a single process.
REDIS_URL = os.environ.get("REDIS_URL")
CHANNEL_LAYERS = {
    "default": (
        {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [REDIS_URL]},
        }
        if REDIS_URL
        else {"BACKEND": "channels.layers.InMemoryChannelLayer"}
    )
}

# D-076: rate-limit counters (D-051) and the admin's failed-login count
# (D-059) live in Redis, so they survive a restart and are shared by every
# server process. Without Redis, and in tests (each test starts with fresh
# counters), they stay in the process's memory.
CACHES = {
    "default": (
        {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            # Database 1, so cache keys never mix with chat's (database 0).
            "LOCATION": REDIS_URL.rsplit("/", 1)[0] + "/1",
            "TIMEOUT": 300,
            "OPTIONS": {"socket_connect_timeout": 2, "socket_timeout": 2},
        }
        if REDIS_URL and not TESTING
        else {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}
    )
}

# D-076: errors are written to the container log (docker compose logs
# backend). Django's default sends them only to ADMINS by email when DEBUG
# is off, and none is set, so a crash in production left no trace at all.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "plain": {"format": "{asctime} {levelname} {name}: {message}", "style": "{"}
    },
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
    "loggers": {
        "django": {"handlers": ["console"], "level": "INFO", "propagate": False},
        # One line per refused or failing request is enough; the access log
        # is Nginx's (D-031).
        "django.request": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
    },
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Every endpoint is private unless a view opts out, so a forgotten
# permission check fails closed rather than leaking data.
REST_FRAMEWORK = {
    # httpOnly cookie for the website, Bearer header for apps (D-029).
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "accounts.authentication.CookieJWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    # Lists come in pages of 20 so a growing creator list stays fast on
    # mobile data.
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    # Rate limits (D-051): stop password guessing, sign-up and report spam,
    # and message floods. Over the limit gets 429 "Too many requests".
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": (
        # The test suite sends hundreds of requests in seconds; its own
        # throttle test sets tight rates explicitly.
        dict.fromkeys(
            [
                "anon",
                "user",
                "auth",
                "email",
                "signup",
                "messages",
                "reports",
                "bookings",
                "ai",
            ],
            "100000/min",
        )
        if TESTING
        else {
            "anon": "200/min",
            "user": "600/min",
            "auth": "10/min",  # Log in, token, Google, register: per IP.
            # Password-reset and verification emails (D-053): per IP or
            # person, so nobody can flood an inbox or our sending limit.
            "email": "5/hour",
            # Each sign-up sends a confirmation email (D-053). Generous, so a
            # class signing up on one college Wi-Fi isn't blocked.
            "signup": "20/hour",
            "messages": "60/min",  # Chat and project chat: per person.
            "reports": "10/hour",
            "bookings": "30/hour",  # New booking requests: per person.
            # D-077: smart search, recommendations and team suggestions may
            # call a language model; this keeps a free tier's quota safe.
            "ai": "30/min",
        }
    ),
}

# Short-lived access tokens limit the damage of a leaked token; the refresh
# token keeps mobile users signed in for a week.
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    # D-051: apps get a new refresh token each time and the old one stops
    # working, so a stolen one is only useful until the next refresh.
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
}
