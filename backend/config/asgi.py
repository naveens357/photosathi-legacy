"""
ASGI entry point for the PhotoSathi API.

Routes normal HTTP requests to Django and `ws://` connections to the chat
consumer, through Django Channels (D-019).
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# Django must be set up before importing anything that touches models.
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import AllowedHostsOriginValidator  # noqa: E402

from chat.middleware import JWTAuthMiddleware  # noqa: E402
from chat.routing import websocket_urlpatterns as chat_routes  # noqa: E402
from projects.routing import websocket_urlpatterns as project_routes  # noqa: E402

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        # SECURITY: reject sockets opened from pages on unknown sites.
        "websocket": AllowedHostsOriginValidator(
            JWTAuthMiddleware(URLRouter(chat_routes + project_routes))
        ),
    }
)
