"""
Bikram Sambat (BS) to AD dates on the server (D-077).

People in Nepal plan weddings in BS ("12 Mangsir"), so the plain-language
search must read BS dates. The website and app convert with the
nepali-date-converter package (D-064); this module holds the same month
lengths for the years PhotoSathi can be booked in, copied from that
package, so the API needs no extra dependency.

BS months have 29 to 32 days and change every year, so they can't be
calculated; only a table works.
"""

from datetime import date, timedelta

# BS 2080 Baisakh 1 = AD 2023-04-14.
EPOCH_BS_YEAR = 2080
EPOCH_AD = date(2023, 4, 14)

# Days in each month, Baisakh to Chaitra, for BS 2080 to 2089
# (AD 2023 to early 2033), from nepali-date-converter 3.4.0.
MONTH_DAYS: dict[int, list[int]] = {
    2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
    2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
    2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
    2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
    2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
    2085: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
    2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
    2087: [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30],
    2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
    2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
}

# Month names as people type them in English, with common spellings.
# Index 0 is Baisakh.
MONTH_NAMES: list[tuple[str, ...]] = [
    ("baisakh", "baishakh", "vaisakh", "vaishakh"),
    ("jestha", "jeth", "jeshtha"),
    ("asar", "asadh", "ashadh", "ashar"),
    ("shrawan", "saun", "sawan", "shravan", "srawan"),
    ("bhadra", "bhadau"),
    ("ashwin", "asoj", "ashoj", "aswin"),
    ("kartik", "kattik", "kartika"),
    ("mangsir", "mangshir", "marga", "mansir"),
    ("poush", "push", "paush", "pus"),
    ("magh", "magha"),
    ("falgun", "fagun", "phalgun", "phagun"),
    ("chaitra", "chait"),
]


def month_index(word: str) -> int | None:
    """The 0-based BS month for a typed name, or None if it isn't one."""
    word = word.lower()
    for index, names in enumerate(MONTH_NAMES):
        if word in names:
            return index
    return None


def bs_to_ad(year: int, month: int, day: int) -> date | None:
    """
    The AD date for a BS date.

    Args:
        year: BS year, 2080 to 2089.
        month: 0-based month (0 = Baisakh).
        day: day of the month, from 1.

    Returns:
        The AD date, or None outside the table or for a day the month
        doesn't have (e.g. 32 Mangsir).
    """
    if year not in MONTH_DAYS or not 0 <= month < 12:
        return None
    if not 1 <= day <= MONTH_DAYS[year][month]:
        return None
    days = sum(sum(MONTH_DAYS[y]) for y in range(EPOCH_BS_YEAR, year))
    days += sum(MONTH_DAYS[year][:month]) + day - 1
    return EPOCH_AD + timedelta(days=days)


def ad_to_bs_year(value: date) -> int | None:
    """The BS year that `value` falls in, or None outside the table."""
    year = EPOCH_BS_YEAR
    start = EPOCH_AD
    while year in MONTH_DAYS:
        end = start + timedelta(days=sum(MONTH_DAYS[year]))
        if start <= value < end:
            return year
        start, year = end, year + 1
    return None


def next_bs_date(month: int, day: int, today: date) -> date | None:
    """
    The next time `day` of BS `month` comes round, today or later.

    "12 Mangsir" without a year means the coming one, like people say it.
    """
    year = ad_to_bs_year(today)
    if year is None:
        return None
    for candidate_year in (year, year + 1):
        result = bs_to_ad(candidate_year, month, day)
        if result and result >= today:
            return result
    return None
