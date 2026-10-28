"""Chat REST routes, mounted at `/api/v1/` (see views.py for the list)."""

from rest_framework.routers import SimpleRouter

from .views import ConversationViewSet

router = SimpleRouter()
router.register("conversations", ConversationViewSet, basename="conversation")

urlpatterns = router.urls
