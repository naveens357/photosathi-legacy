"""Routes for the assistant API (D-077); see views.py."""

from django.urls import path

from .views import ForYouView, SimilarCreatorsView, SmartSearchView, TeamSuggestionView

urlpatterns = [
    path("ai/search/", SmartSearchView.as_view(), name="ai-search"),
    path("ai/for-you/", ForYouView.as_view(), name="ai-for-you"),
    path("ai/team/", TeamSuggestionView.as_view(), name="ai-team"),
    path(
        "creators/<int:pk>/similar/",
        SimilarCreatorsView.as_view(),
        name="creator-similar",
    ),
]
