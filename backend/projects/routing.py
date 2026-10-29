"""WebSocket routes for project group chats, used by config/asgi.py."""

from django.urls import path

from .consumers import ProjectChatConsumer

websocket_urlpatterns = [
    path("ws/projects/<int:project_id>/", ProjectChatConsumer.as_asgi()),
]
