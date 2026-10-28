"""
ASGI entry point for the PhotoSathi API.

Plain Django for now. Sprint 3 wraps this with Django Channels so the same
server also handles real-time chat over WebSockets.
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

application = get_asgi_application()
