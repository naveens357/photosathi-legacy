"""
Project team matcher (D-077): from a written brief to a suggested team.

A business writes "Launch video and Instagram reels for our new café in
Pokhara, around 12 Mangsir, budget 1.5 lakh". The matcher works out which
roles the job needs (here a videographer and a content creator), then
picks the best-fitting creators for each role who are free on those days,
using the same scoring as the recommender (recommend.py).

Roles come from the brief's words and the shoot type ("wedding" needs a
photographer and a videographer). If a language model is set up, it is
asked as well and may add roles the rules missed, each with its reason;
it can never add a role outside PhotoSathi's list or pick the creators.

The owner still sends each booking request themselves (D-044): the
matcher only suggests.
"""

import re
from dataclasses import dataclass
from datetime import date

from bookings.models import Booking
from creators.models import Category, CreatorProfile
from creators.views import public_profiles

from . import llm
from .devanagari import normalize
from .parser import parse
from .recommend import Taste, score
from .search import _merge, categories

ProjectRole = Booking.ProjectRole


@dataclass(frozen=True)
class Role:
    """One kind of person a project can hire."""

    key: str
    label: str
    service: str  # The creator search filter for it.
    project_role: str  # Stored on the booking (D-044).
    words: tuple[str, ...]


ROLES = [
    Role(
        "content",
        "Content creator / influencer",
        "content",
        ProjectRole.CONTENT,
        (
            "influencer",
            "influencers",
            "reel",
            "reels",
            "tiktok",
            "instagram",
            "social media",
            "promote",
            "promotion",
            "marketing",
            "followers",
            "content creator",
            "brand awareness",
            "vlog",
        ),
    ),
    Role(
        "photographer",
        "Photographer",
        "photo",
        ProjectRole.PHOTOGRAPHER,
        (
            "photo",
            "photos",
            "photography",
            "photoshoot",
            "photographer",
            "pictures",
            "catalogue",
            "catalog",
            "album",
            "portraits",
            "headshots",
        ),
    ),
    Role(
        "videographer",
        "Videographer",
        "video",
        ProjectRole.VIDEOGRAPHER,
        (
            "video",
            "videos",
            "film",
            "documentary",
            "cinematic",
            "ad film",
            "commercial",
            "highlight",
            "highlights",
            "aftermovie",
            "teaser",
            "videographer",
        ),
    ),
    Role(
        "editor",
        "Editor",
        "editing",
        ProjectRole.EDITOR,
        (
            "edit",
            "editing",
            "editor",
            "post-production",
            "retouch",
            "colour grading",
            "color grading",
        ),
    ),
    Role(
        "drone",
        "Drone pilot",
        "drone",
        ProjectRole.OTHER,
        ("drone", "aerial"),
    ),
]
ROLE_BY_KEY = {role.key: role for role in ROLES}

# Shoot types that usually need more than one person.
CATEGORY_ROLES = {
    "wedding": ["photographer", "videographer"],
    "pre-wedding": ["photographer", "videographer"],
    "engagement": ["photographer", "videographer"],
    "event": ["photographer", "videographer"],
    "corporate": ["photographer", "videographer"],
    "music-video": ["videographer", "editor"],
    "social-media-content": ["content", "videographer"],
    "product": ["photographer"],
}
PER_ROLE = 3  # Creators suggested for each role.
# Words that show a brief is about a shoot even when it names no role.
SHOOT_WORDS = ("shoot", "shoots", "shooting", "coverage", "cover", "capture")


def roles_from_rules(text: str, category: str | None) -> dict[str, str]:
    """{role key: reason} from the brief's words and its shoot type."""
    found: dict[str, str] = {}
    for role in ROLES:
        hits = [
            w
            for w in role.words
            if re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", text)
        ]
        if hits:
            found[role.key] = f'You mentioned "{hits[0]}".'
    for key in CATEGORY_ROLES.get(category or "", []):
        found.setdefault(key, "Usually needed for this kind of shoot.")
    # A brief that describes a shoot but names no role starts with a
    # photographer. One that doesn't describe a shoot at all ("what is
    # the capital of France?") gets no roles, so the page can ask for a
    # clearer brief instead of guessing (eval t-011, t-014, D-081).
    if not found and any(
        re.search(rf"(?<![a-z]){word}(?![a-z])", text) for word in SHOOT_WORDS
    ):
        found["photographer"] = "Most shoots start with a photographer."
    return found


def roles_from_model(brief: str) -> tuple[dict[str, str], dict | None]:
    """
    ({role key: reason}, the raw answer) from the optional language model;
    ({}, None) when there is none.
    """
    answer = llm.ask_json(
        "You plan a creative team for a shoot in Nepal. Read the brief and "
        "reply with one JSON object only: "
        '{"roles": [{"role": ROLE, "why": "one short sentence"}], '
        '"category": SHOOT_TYPE, "district": DISTRICT, "max_price": NPR, '
        '"dates": ["YYYY-MM-DD"]}. '
        f"ROLE is one of {[role.key for role in ROLES]}; include only roles "
        "the brief needs. "
        f"SHOOT_TYPE is one of {[slug for slug, _ in categories()]}. "
        "Leave out keys the brief does not mention.",
        brief,
    )
    if not answer:
        return {}, None
    found = {}
    for item in (
        answer.get("roles", [])[:5] if isinstance(answer.get("roles"), list) else []
    ):
        if isinstance(item, dict) and item.get("role") in ROLE_BY_KEY:
            # SECURITY: plain, short text only; the page shows it as text.
            why = re.sub(r"[<>]", "", str(item.get("why", "")))[:140].strip()
            found[item["role"]] = why or "Suggested for this brief."
    return found, answer


def _available(queryset, days: list[date]):
    """Only creators free on every day (the same rules as search, D-037)."""
    if not days:
        return queryset
    booked = CreatorProfile.objects.filter(
        bookings__status="confirmed", bookings__event_dates__overlap=days
    ).values("pk")
    return queryset.exclude(busy_dates__date__in=days).exclude(pk__in=booked)


def suggest_team(
    brief: str, today: date, exclude_users: set[int] = frozenset()
) -> dict:
    """
    Suggest roles and creators for a brief.

    Args:
        brief: the project brief, any wording (title, place, dates and
            budget can all be in it).
        today: today in Nepal, for reading dates.
        exclude_users: user ids never suggested (e.g. the owner).

    Returns:
        {"understood": search filters read from the brief,
         "roles": [{role, label, project_role, service, why, creators}],
         "engine": "ai" or "rules"}; each creator is a CreatorProfile with
         `reasons` set, for the view to serialise.
    """
    # D-081: briefs in Nepali script are read like searches.
    text = " ".join(normalize(brief).lower().split())[:1500]
    shoot_types = categories()
    intent = parse(text, shoot_types, today)
    roles = roles_from_rules(text, intent.category)
    engine = "rules"
    if llm.enabled():
        from_model, answer = roles_from_model(brief)
        if answer and _merge(intent, answer, shoot_types, today):
            engine = "ai"
        for key, why in from_model.items():
            if key not in roles:
                roles[key] = why
                engine = "ai"

    taste = Taste(
        categories=(
            {
                pk: 1.0
                for pk in Category.objects.filter(slug=intent.category).values_list(
                    "pk", flat=True
                )
            }
            if intent.category
            else {}
        ),
        districts={intent.district: 1.0} if intent.district else {},
        niches={intent.niche: 1.0} if intent.niche else {},
    )
    picked: set[int] = set()
    result = []
    for key in [role.key for role in ROLES if role.key in roles]:
        role = ROLE_BY_KEY[key]
        queryset = public_profiles().prefetch_related("specialisations")
        queryset = queryset.filter(**{f"offers_{role.service}": True})
        queryset = _available(queryset.exclude(user_id__in=exclude_users), intent.dates)
        if intent.max_price:
            # Each person's price is part of the whole budget, so no single
            # hire may start above it.
            queryset = queryset.exclude(starting_price_npr__gt=intent.max_price)
        scored = []
        for profile in queryset:
            value, reasons = score(taste, profile)
            scored.append((value, profile.pk, profile, reasons))
        scored.sort(key=lambda item: (-item[0], -item[1]))
        # Prefer people not already suggested for another role.
        scored.sort(key=lambda item: item[1] in picked)
        creators = []
        for _, pk, profile, reasons in scored[:PER_ROLE]:
            profile.reasons = reasons
            creators.append(profile)
            picked.add(pk)
        result.append(
            {
                "role": role.key,
                "label": role.label,
                "project_role": role.project_role,
                "service": role.service,
                "why": roles[key],
                "creators": creators,
            }
        )
    return {"understood": intent.params(), "roles": result, "engine": engine}
