"""
Creator recommendations (D-077): "similar creators" and "for you".

A content-based recommender: each creator is described by what they
shoot, where they work, their price, services and rating, and creators
are scored by how closely they match. For "for you", the person's saved
and booked creators are combined into one taste profile first.

Why not collaborative filtering ("people who booked X also booked Y")?
It needs many bookings per creator to work; a new marketplace has too
few (the "cold start" problem). Content-based scores work from day one
and can explain themselves ("Also shoots weddings · Same district"),
and collaborative signals can be blended in later.

Runs in Python over the listed creators, which is fast at FYP scale
(hundreds); a larger site would precompute scores in the scheduler.
"""

import math
from dataclasses import dataclass, field

from django.db.models import F

from bookings.models import Booking
from creators.choices import DISTRICTS_BY_PROVINCE, NICHE_CHOICES
from creators.models import CreatorProfile, Favourite
from creators.views import public_profiles

PROVINCE_OF = {
    district: province
    for province, districts in DISTRICTS_BY_PROVINCE.items()
    for district in districts
}
NICHE_LABELS = dict(NICHE_CHOICES)
SERVICE_FIELDS = [
    "offers_photo",
    "offers_video",
    "offers_content",
    "offers_editing",
    "offers_drone",
]

# How much each signal counts. Shoot type matters most: a wedding client
# wants wedding photographers, wherever they are.
WEIGHTS = {
    "category": 3.0,
    "district": 1.5,
    "province": 0.75,
    "price": 1.5,
    "service": 1.5,
    "niche": 1.0,
    "kind": 0.5,
    "rating": 0.75,
}


@dataclass
class Taste:
    """What someone is looking for, built from one or more creators."""

    categories: dict[int, float] = field(default_factory=dict)  # Category id -> weight.
    districts: dict[str, float] = field(default_factory=dict)
    services: dict[str, float] = field(default_factory=dict)
    niches: dict[str, float] = field(default_factory=dict)
    kinds: dict[str, float] = field(default_factory=dict)
    price: float | None = None  # Typical starting price in NPR.

    def is_empty(self) -> bool:
        """True when there is nothing to match against."""
        return not (self.categories or self.districts or self.services)


def _normalise(counts: dict) -> dict:
    """Scale weights so the largest is 1."""
    top = max(counts.values(), default=0)
    return {key: value / top for key, value in counts.items()} if top else {}


def taste_of(profiles: list[CreatorProfile]) -> Taste:
    """
    Combine creators into one taste profile.

    Each creator counts once; a shoot type two saved creators share counts
    twice as much as one only one of them does.
    """
    taste = Taste()
    prices = []
    for profile in profiles:
        for category in profile.specialisations.all():
            taste.categories[category.pk] = taste.categories.get(category.pk, 0) + 1
        if profile.district:
            taste.districts[profile.district] = (
                taste.districts.get(profile.district, 0) + 1
            )
        for name in SERVICE_FIELDS:
            if getattr(profile, name):
                taste.services[name] = taste.services.get(name, 0) + 1
        for niche in profile.content_niches or []:
            taste.niches[niche] = taste.niches.get(niche, 0) + 1
        taste.kinds[profile.kind] = taste.kinds.get(profile.kind, 0) + 1
        price = getattr(profile, "starting_price_npr", None)
        if price:
            prices.append(price)
    taste.categories = _normalise(taste.categories)
    taste.districts = _normalise(taste.districts)
    taste.services = _normalise(taste.services)
    taste.niches = _normalise(taste.niches)
    taste.kinds = _normalise(taste.kinds)
    if prices:
        # The geometric mean: prices vary by multiples, not by amounts.
        taste.price = math.exp(sum(math.log(p) for p in prices) / len(prices))
    return taste


def _overlap(wanted: dict, offered: set) -> float:
    """How much of what is wanted the creator offers, 0 to 1."""
    total = sum(wanted.values())
    return sum(wanted.get(key, 0) for key in offered) / total if total else 0.0


def score(taste: Taste, profile: CreatorProfile) -> tuple[float, list[str]]:
    """
    How well a creator fits a taste, with the reasons shown to the person.

    Returns:
        (score, reasons): higher is better; reasons are short phrases for
        the strongest matches, e.g. "Also shoots Wedding".
    """
    reasons: list[str] = []
    total = 0.0

    categories = {c.pk: c.name for c in profile.specialisations.all()}
    category_match = _overlap(taste.categories, set(categories))
    total += WEIGHTS["category"] * category_match
    shared = [categories[pk] for pk in categories if pk in taste.categories]
    if shared:
        reasons.append("Shoots " + ", ".join(sorted(shared)[:2]))

    if profile.district and taste.districts.get(profile.district):
        total += WEIGHTS["district"] * taste.districts[profile.district]
        reasons.append(f"Works in {profile.district}")
    elif profile.district:
        province = PROVINCE_OF.get(profile.district)
        same = sum(
            weight
            for district, weight in taste.districts.items()
            if PROVINCE_OF.get(district) == province
        )
        if same:
            total += WEIGHTS["province"] * min(same, 1.0)
            reasons.append(f"Nearby, in {province} Province")

    price = getattr(profile, "starting_price_npr", None)
    if taste.price and price:
        # 1 at the same price, 0 at four times (or a quarter of) it.
        closeness = max(0.0, 1 - abs(math.log(price / taste.price)) / math.log(4))
        total += WEIGHTS["price"] * closeness
        if closeness >= 0.7:
            reasons.append("Similar price")

    offered = {name for name in SERVICE_FIELDS if getattr(profile, name)}
    total += WEIGHTS["service"] * _overlap(taste.services, offered)
    niches = [n for n in profile.content_niches or [] if n in taste.niches]
    total += WEIGHTS["niche"] * _overlap(taste.niches, set(niches))
    if niches:
        reasons.insert(0, f"Makes {NICHE_LABELS[niches[0]].lower()} content")
    total += WEIGHTS["kind"] * taste.kinds.get(profile.kind, 0)

    rating = getattr(profile, "average_rating", None)
    if rating:
        total += WEIGHTS["rating"] * (float(rating) / 5)
        if rating >= 4.5:
            reasons.append(f"Rated {float(rating):.1f}")
    if profile.is_verified:
        total += 0.25
    return total, reasons[:3]


def _candidates():
    """Listed creators with what scoring reads, in one query plus one."""
    return public_profiles().prefetch_related("specialisations")


def rank(
    taste: Taste, exclude: set[int], limit: int
) -> list[tuple[CreatorProfile, list[str]]]:
    """The best `limit` creators for a taste, skipping `exclude` ids."""
    scored = []
    for profile in _candidates().exclude(pk__in=exclude):
        value, reasons = score(taste, profile)
        if value > 0:
            scored.append((value, profile.pk, profile, reasons))
    # Highest score first; the id breaks ties so the order never jumps.
    scored.sort(key=lambda item: (-item[0], -item[1]))
    return [(profile, reasons) for _, _, profile, reasons in scored[:limit]]


def similar_to(profile: CreatorProfile, limit: int = 6):
    """Creators most like `profile` (for its profile page)."""
    source = _candidates().filter(pk=profile.pk).first() or profile
    return rank(taste_of([source]), {profile.pk}, limit)


def for_user(user, limit: int = 8) -> tuple[list, str]:
    """
    Recommendations for a signed-in person.

    Built from the creators they saved (D-038) and booked. Creators they
    already booked are left out; saved ones too, as they know them.

    Returns:
        (results, basis): basis is "history" when built from their saves
        and bookings, or "popular" (top rated) when they have none yet.
    """
    saved = set(
        Favourite.objects.filter(user=user).values_list("creator_id", flat=True)
    )
    booked = set(
        Booking.objects.filter(client=user).values_list("creator_id", flat=True)
    )
    own = set(CreatorProfile.objects.filter(user=user).values_list("pk", flat=True))
    known = saved | booked
    if known:
        taste = taste_of(list(_candidates().filter(pk__in=known)))
        if not taste.is_empty():
            return rank(taste, known | own, limit), "history"
    popular = (
        _candidates()
        .exclude(pk__in=own)
        .order_by(F("average_rating").desc(nulls_last=True), "-review_count", "-pk")[
            :limit
        ]
    )
    return [(profile, ["Top rated"]) for profile in popular], "popular"
