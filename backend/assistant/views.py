"""
Assistant API (D-077), mounted at `/api/v1/`.

    GET  /api/v1/ai/search/?q=...        plain words -> search filters
    GET  /api/v1/creators/<id>/similar/  creators like this one
    GET  /api/v1/ai/for-you/             recommendations (signed in)
    POST /api/v1/ai/team/                suggest a team for a project brief
                                         ({"project": id} or {"brief": "..."})

All are rate limited under the "ai" scope, because each may call the
optional language model.
"""

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from creators.serializers import CreatorProfileSerializer
from creators.views import public_profiles
from projects.models import Project

from .recommend import for_user, similar_to
from .search import understand
from .team import suggest_team


def cards(request: Request, pairs) -> list[dict]:
    """Search cards for (creator, reasons) pairs, each with its reasons."""
    return [
        {
            **CreatorProfileSerializer(profile, context={"request": request}).data,
            "reasons": reasons,
        }
        for profile, reasons in pairs
    ]


class AssistantView(APIView):
    """Shared settings: the "ai" rate limit."""

    throttle_scope = "ai"


class SmartSearchView(AssistantView):
    """GET /api/v1/ai/search/?q=... : read a plain-language search."""

    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        """
        Returns:
            {"filters": {query parameters for /api/v1/creators/},
             "engine": "rules" or "ai", "understood": bool}.
        """
        query = request.query_params.get("q", "").strip()[:300]
        if not query:
            raise ValidationError({"q": "Type what you're looking for."})
        intent, engine = understand(query, timezone.localdate())
        return Response(
            {
                "filters": intent.params(),
                "engine": engine,
                "understood": not intent.is_empty(),
            }
        )


class SimilarCreatorsView(AssistantView):
    """GET /api/v1/creators/<id>/similar/ : creators like this one."""

    permission_classes = [AllowAny]

    def get(self, request: Request, pk: int) -> Response:
        """Up to 6 cards with reasons; 404 for profiles that aren't public."""
        profile = get_object_or_404(public_profiles(), pk=pk)
        return Response(cards(request, similar_to(profile)))


class ForYouView(AssistantView):
    """GET /api/v1/ai/for-you/ : recommendations for the signed-in person."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        """
        Returns:
            {"basis": "history" or "popular", "results": [cards]}.
        """
        results, basis = for_user(request.user)
        return Response({"basis": basis, "results": cards(request, results)})


def project_brief(project: Project) -> str:
    """One text from a project's fields, for the team matcher to read."""
    parts = [project.title, project.brief, project.location, project.district]
    if project.shoot_date:
        parts.append(f"on {project.shoot_date.isoformat()}")
    if project.budget_npr:
        parts.append(f"budget {project.budget_npr}")
    return ". ".join(part for part in parts if part)


class TeamSuggestionView(AssistantView):
    """POST /api/v1/ai/team/ : suggest roles and creators for a brief."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        """
        Body: {"project": id} to use a project's brief (owner only), or
        {"brief": "..."} for any text.

        Returns:
            {"understood", "engine", "roles": [{role, label, project_role,
             service, why, creators: [cards]}]}.

        Raises:
            PermissionDenied: the project isn't the person's own.
        """
        project_id = request.data.get("project")
        if project_id:
            project = get_object_or_404(Project, pk=project_id)
            # SECURITY: only the owner may plan their project's team.
            if project.owner_id != request.user.pk:
                raise PermissionDenied("Only the project's owner can do this.")
            brief = project_brief(project)
        else:
            brief = str(request.data.get("brief", "")).strip()
        if len(brief) < 10:
            raise ValidationError({"brief": "Describe the job in a sentence or two."})
        plan = suggest_team(brief, timezone.localdate(), {request.user.pk})
        for role in plan["roles"]:
            role["creators"] = cards(
                request, [(c, c.reasons) for c in role["creators"]]
            )
        return Response(plan)
