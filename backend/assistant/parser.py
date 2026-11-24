"""
Read a plain-language search into creator filters (D-077).

"wedding photographer in Pokhara under 1 lakh free on 12 Mangsir" becomes
category=wedding, service=photo, district=Kaski, max_price=100000 and
available_on=2026-11-28: the same filters the search page already uses,
so the result is an ordinary, explainable search.

This is the free engine. It always runs, needs no internet, and its
answers can be tested. The optional language model (llm.py) only fills
in what this parser couldn't read; see search.py.

It knows Nepal's words: the 77 districts and big towns, BS months
("Mangsir"), lakh and hajar amounts, and local names for ceremonies
(bibaha, pasni, bartaman).
"""

import re
from dataclasses import dataclass, field
from datetime import date, timedelta

from config.limits import MAX_NPR, latest_date
from creators.choices import DISTRICTS_BY_PROVINCE, NICHE_CHOICES

from .devanagari import normalize
from .nepali_dates import bs_to_ad, month_index, next_bs_date

ALL_DISTRICTS = [d for districts in DISTRICTS_BY_PROVINCE.values() for d in districts]

# Towns and short names people type, mapped to the district search uses.
TOWNS = {
    "ktm": "Kathmandu",
    "pokhara": "Kaski",
    "patan": "Lalitpur",
    "bharatpur": "Chitwan",
    "sauraha": "Chitwan",
    "biratnagar": "Morang",
    "dharan": "Sunsari",
    "itahari": "Sunsari",
    "butwal": "Rupandehi",
    "bhairahawa": "Rupandehi",
    "lumbini": "Rupandehi",
    "janakpur": "Dhanusha",
    "birgunj": "Parsa",
    "nepalgunj": "Banke",
    "hetauda": "Makwanpur",
    "dhangadhi": "Kailali",
    "damak": "Jhapa",
    "birtamod": "Jhapa",
    "nagarkot": "Bhaktapur",
    "dhulikhel": "Kavrepalanchok",
    "bandipur": "Tanahun",
    "tansen": "Palpa",
    "mustang": "Mustang",
}

# Extra words for each shoot type, by category slug. Category names from
# the database are matched too, so a new category works without a code
# change; these add local and everyday words for the starting ones.
CATEGORY_WORDS = {
    "pre-wedding": ["pre-wedding", "prewedding", "pre wedding"],
    "wedding": ["wedding", "weddings", "bibaha", "biwaha", "bihe", "marriage"],
    "engagement": ["engagement", "sagai", "ring ceremony"],
    "bratabandha": ["bratabandha", "bratabanda", "bartaman", "bartabandha"],
    "pasni": ["pasni", "rice feeding", "annaprashan"],
    "birthday": ["birthday", "bday"],
    "portrait": ["portrait", "portraits", "headshot", "headshots"],
    "event": ["event", "events", "party", "concert"],
    "corporate": ["corporate", "conference", "office"],
    "product": ["product", "products", "ecommerce", "e-commerce", "menu"],
    "fashion": ["fashion", "lookbook"],
    "real-estate": ["real estate", "property", "interior", "interiors"],
    "travel-and-landscape": ["travel", "landscape", "trek", "trekking"],
    "music-video": ["music video", "music videos"],
    "social-media-content": ["social media"],
}

# Services, most specific first: "drone video" is a drone job.
SERVICE_WORDS = [
    ("drone", ["drone", "aerial"]),
    (
        "content",
        [
            "influencer",
            "influencers",
            "content creator",
            "content creators",
            "reel",
            "reels",
            "tiktok",
            "tiktoker",
            "youtuber",
            "vlogger",
            "instagram",
        ],
    ),
    ("editing", ["editor", "editors", "editing", "retouch", "retouching"]),
    (
        "video",
        [
            "video",
            "videos",
            "videographer",
            "cinematographer",
            "cinematography",
            "film",
            "filmmaker",
            "cinematic",
        ],
    ),
    ("photo", ["photographer", "photographers", "photo", "photos", "photography"]),
]

# Influencer niches (D-070), only used when the search is for content.
NICHE_WORDS = {
    "food": ["food", "restaurant", "cafe", "café", "bakery"],
    "travel": ["travel", "hotel", "resort", "homestay", "tourism"],
    "reviews": ["review", "reviews", "unboxing"],
    "tech": ["tech", "gadget", "gadgets", "phone", "phones"],
    "fashion": ["fashion", "clothing", "boutique"],
    "beauty": ["beauty", "skincare", "makeup", "salon"],
    "fitness": ["fitness", "gym", "health"],
    "lifestyle": ["lifestyle", "vlog", "vlogs"],
    "comedy": ["comedy", "funny"],
    "music": ["music", "dance"],
    "education": ["education", "school", "college", "institute"],
    "automotive": ["car", "cars", "bike", "bikes", "automotive"],
    "real_estate": ["real estate", "property", "apartment"],
    "events": ["nightlife", "club", "bar"],
}
assert set(NICHE_WORDS) <= {value for value, _ in NICHE_CHOICES}

ENGLISH_MONTHS = {
    name: number
    for number, names in enumerate(
        [
            ("jan", "january"),
            ("feb", "february"),
            ("mar", "march"),
            ("apr", "april"),
            ("may",),
            ("jun", "june"),
            ("jul", "july"),
            ("aug", "august"),
            ("sep", "sept", "september"),
            ("oct", "october"),
            ("nov", "november"),
            ("dec", "december"),
        ],
        start=1,
    )
    for name in names
}
WEEKDAYS = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
]

# "50,000", "1.5", "60" followed by an optional unit.
AMOUNT = (
    r"(?:rs\.?|npr|nrs\.?)?\s*(\d[\d,]*(?:\.\d+)?)\s*"
    r"(k|thousand|hajar|hazar|lakhs?|lacs?|l|crore)?\b"
)
UNITS = {
    "k": 1_000,
    "thousand": 1_000,
    "hajar": 1_000,
    "hazar": 1_000,
    "lakh": 100_000,
    "lakhs": 100_000,
    "lac": 100_000,
    "lacs": 100_000,
    "l": 100_000,
    "crore": 10_000_000,
}
MAX_DAYS = 10  # The most days one search can ask about.


@dataclass
class SearchIntent:
    """What a plain-language search asked for, as search-page filters."""

    category: str | None = None  # Category slug.
    district: str | None = None
    service: str | None = None  # photo, video, content, editing or drone.
    kind: str | None = None  # "studio" when the person asked for studios.
    niche: str | None = None
    min_price: int | None = None
    max_price: int | None = None
    dates: list[date] = field(default_factory=list)
    ordering: str | None = None
    verified: bool = False

    def params(self) -> dict[str, str]:
        """The filters as /api/v1/creators/ query parameters."""
        values = {
            "category": self.category,
            "district": self.district,
            "service": self.service,
            "kind": self.kind,
            "niche": self.niche,
            "min_price": self.min_price,
            "max_price": self.max_price,
            "ordering": self.ordering,
            "verified": "true" if self.verified else None,
            "available_on": ",".join(d.isoformat() for d in self.dates) or None,
        }
        return {key: str(value) for key, value in values.items() if value is not None}

    def is_empty(self) -> bool:
        """True when nothing could be read from the text."""
        return not self.params()


def _amount(number: str, unit: str | None) -> int | None:
    """NPR from a typed number and unit, e.g. ("1.5", "lakh") -> 150000."""
    try:
        value = float(number.replace(",", ""))
    except ValueError:
        return None
    # A bare small number is a count or a day ("for 2 days", "from 12 to
    # 14 Mangsir"), not a price: no shoot costs under NPR 500.
    if not unit and value < 500:
        return None
    value *= UNITS.get(unit or "", 1)
    amount = round(value)
    return amount if 1 <= amount <= MAX_NPR else None


def read_budget(text: str) -> tuple[int | None, int | None]:
    """
    The (min, max) budget in NPR from words like "under 60k",
    "below 1 lakh", "between 40000 and 80000" or "over 2 lakh".
    """
    between = re.search(
        rf"(?:between|from)\s+{AMOUNT}\s*(?:and|to|-)\s*{AMOUNT}", text
    ) or re.search(rf"{AMOUNT}\s*(?:-|to)\s*{AMOUNT}\s*(?:budget|npr|rs)", text)
    if between:
        low_unit = between.group(2) or between.group(4)
        low = _amount(between.group(1), low_unit)
        high = _amount(between.group(3), between.group(4))
        if low and high and low <= high:
            return low, high
    low = high = None
    upper = re.search(
        rf"(?:under|below|less than|upto|up to|max(?:imum)?|within|"
        rf"no more than|budget(?: of| is)?|for)\s*{AMOUNT}",
        text,
    )
    if upper:
        high = _amount(upper.group(1), upper.group(2))
    lower = re.search(
        rf"(?:over|above|more than|at least|min(?:imum)?|starting from)\s*{AMOUNT}",
        text,
    )
    if lower:
        low = _amount(lower.group(1), lower.group(2))
    return low, high


def _keep(days: list[date], today: date) -> list[date]:
    """Only bookable days (today up to two years ahead), sorted, no repeats."""
    last = latest_date()
    return sorted({d for d in days if today <= d <= last})[:MAX_DAYS]


def _day_numbers(text: str) -> list[int]:
    """1-31 from "12", "12th", "12-14" (a range) or "12, 13 and 14"."""
    span = re.fullmatch(r"(\d{1,2})(?:st|nd|rd|th)?\s*(?:-|to)\s*(\d{1,2})", text)
    if span:
        first, last = int(span.group(1)), int(span.group(2))
        if 1 <= first <= last <= 32 and last - first < MAX_DAYS:
            return list(range(first, last + 1))
        return []
    return [int(n) for n in re.findall(r"\d{1,2}", text) if 1 <= int(n) <= 32]


def read_dates(text: str, today: date) -> list[date]:
    """
    Every shoot day mentioned: BS ("12 Mangsir", "12-14 Mangsir 2083"),
    AD ("12 December", "Dec 12", "2026-12-12"), "today", "tomorrow" and
    weekdays ("next Saturday").
    """
    days: list[date] = []
    for found in re.findall(r"\b(20\d\d)-(\d\d)-(\d\d)\b", text):
        try:
            days.append(date(int(found[0]), int(found[1]), int(found[2])))
        except ValueError:
            pass

    # A list or range of day numbers followed by a month name, or a month
    # name followed by day numbers, with an optional year after.
    numbers = (
        r"(\d{1,2}(?:st|nd|rd|th)?(?:\s*(?:,|and|&|-|to)\s*\d{1,2}(?:st|nd|rd|th)?)*)"
    )
    month_word = r"([a-z]+)"
    patterns = [
        rf"\b{numbers}\s*(?:of\s+)?{month_word}\b(?:,?\s*(\d{{4}}))?",
        rf"\b{month_word}\s+{numbers}\b(?:,?\s*(\d{{4}}))?",
    ]
    for index, pattern in enumerate(patterns):
        for match in re.finditer(pattern, text):
            groups = match.groups()
            day_text, word = (
                (groups[0], groups[1]) if index == 0 else (groups[1], groups[0])
            )
            year = int(groups[2]) if groups[2] else None
            day_list = _day_numbers(day_text)
            bs_month = month_index(word)
            if bs_month is not None:
                for day in day_list:
                    if year and 2080 <= year <= 2089:
                        result = bs_to_ad(year, bs_month, day)
                    else:
                        result = next_bs_date(bs_month, day, today)
                    if result:
                        days.append(result)
            elif word in ENGLISH_MONTHS:
                month = ENGLISH_MONTHS[word]
                for day in day_list:
                    for candidate_year in (
                        [year] if year else [today.year, today.year + 1]
                    ):
                        try:
                            result = date(candidate_year, month, day)
                        except ValueError:
                            continue
                        if year or result >= today:
                            days.append(result)
                            break

    if re.search(r"\bday after tomorrow\b", text):
        days.append(today + timedelta(days=2))
    elif re.search(r"\btomorrow\b", text):
        days.append(today + timedelta(days=1))
    if re.search(r"\btoday\b", text):
        days.append(today)
    for match in re.finditer(
        r"\b(?:this|next|on)?\s*(" + "|".join(WEEKDAYS) + r")\b", text
    ):
        ahead = (WEEKDAYS.index(match.group(1)) - today.weekday()) % 7 or 7
        days.append(today + timedelta(days=ahead))
    return _keep(days, today)


def _has(text: str, phrase: str) -> bool:
    """`phrase` appears as whole words in `text`."""
    return re.search(rf"(?<![a-z]){re.escape(phrase)}(?![a-z])", text) is not None


def read_category(text: str, categories: list[tuple[str, str]]) -> str | None:
    """
    The shoot-type slug mentioned, longest phrase first, so "pre-wedding"
    wins over "wedding" and "music video" over "video".
    """
    known = {slug for slug, _ in categories}
    phrases = [(name.lower(), slug) for slug, name in categories]
    phrases += [
        (word, slug)
        for slug, words in CATEGORY_WORDS.items()
        if slug in known
        for word in words
    ]
    for phrase, slug in sorted(phrases, key=lambda item: -len(item[0])):
        if _has(text, phrase):
            return slug
    return None


def read_district(text: str) -> str | None:
    """A district named directly, or through a town ("Pokhara" -> Kaski)."""
    for district in ALL_DISTRICTS:
        if _has(text, district.lower()):
            return district
    for town, district in TOWNS.items():
        if _has(text, town):
            return district
    return None


def read_service(text: str) -> str | None:
    """
    One service, the most specific first. "Photo and video" names two,
    so no service filter is used: both kinds of creator are wanted.
    """
    found = [
        service
        for service, words in SERVICE_WORDS
        if any(_has(text, word) for word in words)
    ]
    if {"photo", "video"} <= set(found) and len(found) == 2:
        return None
    return found[0] if found else None


def parse(text: str, categories: list[tuple[str, str]], today: date) -> SearchIntent:
    """
    Read a plain-language search.

    Args:
        text: what the person typed, any case.
        categories: (slug, name) of each active shoot type.
        today: the current day in Nepal, so "tomorrow" and "12 Mangsir"
            resolve correctly (and tests can fix it).

    Returns:
        The filters found; empty when the text names none.
    """
    # D-081: Nepali-script words become the words the rules below read.
    text = " ".join(normalize(text).lower().split())[:300]
    intent = SearchIntent()
    intent.service = read_service(text)
    intent.category = read_category(text, categories)
    # "Music video" and "social media" are shoot types; don't also make
    # them a service filter that would hide photographers who do them.
    if intent.category == "music-video" and intent.service == "video":
        intent.service = None
    intent.district = read_district(text)
    intent.min_price, intent.max_price = read_budget(text)
    intent.dates = read_dates(text, today)
    if _has(text, "studio") or _has(text, "studios"):
        intent.kind = "studio"
    if intent.service == "content":
        for niche, words in NICHE_WORDS.items():
            if any(_has(text, word) for word in words):
                intent.niche = niche
                break
        # An influencer search with a niche ("food", "travel") is about the
        # niche, not a shoot type: words like "travel" or "fashion" would
        # otherwise also add a shoot type and hide influencers who didn't
        # tick it (eval s-014, D-081).
        if intent.niche:
            intent.category = None
    if re.search(r"\b(cheap|cheapest|affordable|low cost|budget friendly)\b", text):
        intent.ordering = "price_low"
    elif re.search(r"\b(best|top|top rated|highest rated|recommended)\b", text):
        intent.ordering = "rating"
    elif intent.service == "content" and re.search(
        r"\b(most followers|biggest|popular)\b", text
    ):
        intent.ordering = "followers"
    intent.verified = _has(text, "verified")
    return intent
