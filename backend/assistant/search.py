"""
Plain-language search (D-077): the parser first, then the optional model.

The rule-based parser reads what it can. If a language model is set up,
it is asked too, and fills only the filters the parser left empty, so a
clear sentence gives the same answer with or without AI, and the model
can never override a filter the person spelled out.
"""

from datetime import date

from creators.choices import NICHE_CHOICES
from creators.models import Category

from . import llm
from .parser import ALL_DISTRICTS, SearchIntent, parse

SERVICES = ["photo", "video", "content", "editing", "drone"]
ORDERINGS = ["rating", "price_low", "followers"]


def categories() -> list[tuple[str, str]]:
    """(slug, name) for every active shoot type."""
    return list(Category.objects.filter(is_active=True).values_list("slug", "name"))


def _instructions(shoot_types: list[tuple[str, str]], today: date) -> str:
    """The extraction prompt, listing every value the model may use."""
    return (
        "You turn a search for photographers, videographers, influencers, "
        "editors or drone pilots in Nepal into filters. Today is "
        f"{today.isoformat()}. Reply with one JSON object only, using only "
        "these keys and leaving out any that the text does not mention:\n"
        f'"category": one of {[slug for slug, _ in shoot_types]}\n'
        f'"district": one of the 77 districts of Nepal, spelled as in {ALL_DISTRICTS}'
        " (map towns to their district, e.g. Pokhara -> Kaski)\n"
        f'"service": one of {SERVICES}\n'
        f'"niche": one of {[value for value, _ in NICHE_CHOICES]} (influencers only)\n'
        '"min_price", "max_price": whole NPR amounts (1 lakh = 100000)\n'
        '"dates": list of AD dates as "YYYY-MM-DD" (convert Bikram Sambat dates)\n'
        f'"ordering": one of {ORDERINGS}\n'
        '"studio": true if they want a studio rather than a freelancer'
    )


def _merge(intent: SearchIntent, answer: dict, shoot_types, today: date) -> bool:
    """
    Copy valid model values into empty filters.

    SECURITY: every value is checked against PhotoSathi's own lists and
    limits; anything else is dropped.

    Returns:
        True if the model added at least one filter.
    """
    added = False

    def fill(name: str, value) -> None:
        nonlocal added
        if getattr(intent, name) in (None, [], False) and value not in (None, [], ""):
            setattr(intent, name, value)
            added = True

    slugs = {slug for slug, _ in shoot_types}
    if answer.get("category") in slugs:
        fill("category", answer["category"])
    if answer.get("district") in ALL_DISTRICTS:
        fill("district", answer["district"])
    if answer.get("service") in SERVICES:
        fill("service", answer["service"])
    if answer.get("niche") in dict(NICHE_CHOICES):
        fill("niche", answer["niche"])
    if answer.get("ordering") in ORDERINGS:
        fill("ordering", answer["ordering"])
    if answer.get("studio") is True:
        fill("kind", "studio")
    for name in ("min_price", "max_price"):
        value = answer.get(name)
        if isinstance(value, int) and not isinstance(value, bool):
            from config.limits import MAX_NPR

            if 1 <= value <= MAX_NPR:
                fill(name, value)
    if isinstance(answer.get("dates"), list):
        from .parser import _keep

        days = []
        for text in answer["dates"][:10]:
            try:
                days.append(date.fromisoformat(str(text)))
            except ValueError:
                continue
        fill("dates", _keep(days, today))
    return added


def understand(text: str, today: date) -> tuple[SearchIntent, str]:
    """
    Read a plain-language search.

    Returns:
        (filters, engine): engine is "ai" when the model added something,
        else "rules".
    """
    shoot_types = categories()
    intent = parse(text, shoot_types, today)
    if llm.enabled():
        answer = llm.ask_json(_instructions(shoot_types, today), text)
        if answer and _merge(intent, answer, shoot_types, today):
            return intent, "ai"
    return intent, "rules"
